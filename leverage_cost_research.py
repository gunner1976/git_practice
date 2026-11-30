#!/usr/bin/env python3
"""Two longer-history views of leverage, tested against the Nasdaq.

1. Futures financing spread: the yearly rate implied by Nasdaq-100 and S&P 500
   futures over the cash index, minus the 3-month Treasury bill yield. It is
   what institutions pay above cash rates to hold stocks through futures.
2. Margin debt: FINRA's monthly total borrowed in customer margin accounts.

Writes leverage_cost_futures.json and leverage_cost_margin.json and prints how
each related to later Nasdaq returns. Read-only research; no trading.

    pip install yfinance pandas numpy openpyxl requests
    python leverage_cost_research.py
"""
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import yfinance as yf

FINRA_XLSX = "https://www.finra.org/sites/default/files/2021-03/margin-statistics.xlsx"
MIN_DAYS_TO_EXPIRY = 14  # the implied rate is too noisy close to expiry


def third_friday(year: int, month: int) -> pd.Timestamp:
    first = pd.Timestamp(year, month, 1)
    return first + pd.Timedelta(days=(4 - first.weekday()) % 7 + 14)


def next_expiry(day: pd.Timestamp) -> pd.Timestamp:
    """Next quarterly index-futures expiry (third Friday of Mar/Jun/Sep/Dec)."""
    for year in (day.year, day.year + 1):
        for month in (3, 6, 9, 12):
            exp = third_friday(year, month)
            if exp > day:
                return exp
    raise ValueError(day)


def financing_spread(fut: pd.Series, spot: pd.Series, div_yield: pd.Series, tbill: pd.Series) -> pd.Series:
    """Implied financing rate minus T-bill yield, in percent a year."""
    df = pd.DataFrame({"f": fut, "s": spot, "q": div_yield, "rf": tbill}).dropna()
    days = np.array([(next_expiry(d) - d).days for d in df.index])
    implied = np.log(df["f"] / df["s"]) / (days / 365.0) * 100 + df["q"]
    out = (implied - df["rf"]).where(days >= MIN_DAYS_TO_EXPIRY)
    return out


def trailing_dividend_yield(ticker: str, price: pd.Series) -> pd.Series:
    div = yf.Ticker(ticker).dividends
    div.index = div.index.tz_localize(None).normalize()
    yearly = div.resample("D").sum().rolling(365, min_periods=200).sum()
    return (yearly.reindex(price.index, method="ffill") / price * 100).ffill()


def bucket_table(signal: pd.Series, fwd: dict, labels=("lowest fifth", "second", "middle", "fourth", "highest fifth")) -> pd.DataFrame:
    df = pd.DataFrame({"sig": signal, **fwd}).dropna(subset=["sig"])
    df["bucket"] = pd.qcut(df["sig"], 5, labels=labels)
    agg = {"n": ("sig", "count"), "signal": ("sig", "mean")}
    for k in fwd:
        agg[f"{k} avg %"] = (k, lambda x: x.mean() * 100)
        agg[f"{k} up %"] = (k, lambda x: (x.dropna() > 0).mean() * 100)
    return df.groupby("bucket", observed=True).agg(**agg).round(1)


def main() -> None:
    px = yf.download(["NQ=F", "ES=F", "^NDX", "^GSPC", "^IRX", "QQQ", "SPY", "^IXIC"], start="1997-01-01", auto_adjust=False, progress=False)["Close"]
    tbill = px["^IRX"]

    # ---- 1. futures financing spread -------------------------------------
    spreads = {}
    for name, fut, spot, etf in (("nasdaq", "NQ=F", "^NDX", "QQQ"), ("sp500", "ES=F", "^GSPC", "SPY")):
        q = trailing_dividend_yield(etf, px[etf])
        spreads[name] = financing_spread(px[fut], px[spot], q, tbill)
    fin = pd.DataFrame(spreads).loc["2005-01-01":]
    fin["avg"] = fin.mean(axis=1)
    smooth = fin["avg"].rolling(20, min_periods=8).median()
    print("financing spread, daily noise (std of raw daily value, % a year):", fin[["nasdaq", "sp500"]].std().round(2).to_dict())
    print("20-day median spread quantiles:", smooth.quantile([0.1, 0.5, 0.9]).round(2).to_dict(), "| latest", round(float(smooth.dropna().iloc[-1]), 2), smooth.dropna().index[-1].date())
    ndx = px["^NDX"]
    fwd = {f"next {n}d": ndx.shift(-n) / ndx - 1 for n in (20, 60, 120)}
    print("\nNasdaq-100 after each level of the futures financing spread (2005 on):")
    print(bucket_table(smooth, fwd).to_string())
    x = pd.DataFrame({"s": smooth, "f": fwd["next 60d"]}).dropna()
    print("correlation with next-60-day return:", round(x["s"].corr(x["f"]), 2))

    # ---- 2. margin debt ---------------------------------------------------
    book = pd.read_excel(io.BytesIO(requests.get(FINRA_XLSX, headers={"User-Agent": "Mozilla/5.0"}, timeout=60).content))
    book.columns = ["month", "debit", "credit_cash", "credit_margin"]
    m = book.assign(month=pd.to_datetime(book["month"])).set_index("month").sort_index()
    m.index = m.index + pd.offsets.MonthEnd(0)
    spx = px["^GSPC"].resample("ME").last()
    comp = px["^IXIC"].resample("ME").last()
    md = pd.DataFrame({"debit_bn": m["debit"] / 1000, "yoy": m["debit"].pct_change(12) * 100})
    md["vs_market"] = md["debit_bn"] / spx  # borrowing relative to the level of the stock market
    md["vs_market_z"] = (md["vs_market"] - md["vs_market"].rolling(60, min_periods=36).mean()) / md["vs_market"].rolling(60, min_periods=36).std()
    md["chg3m"] = m["debit"].pct_change(3) * 100
    # FINRA publishes about three weeks after month end: use each reading one month late.
    avail = md.shift(1)
    fwd_m = {f"next {n}m": comp.shift(-n) / comp - 1 for n in (3, 6, 12)}
    for col, label in (("yoy", "margin debt growth over 12 months"), ("vs_market_z", "margin debt relative to the market, vs its 5-year norm"), ("chg3m", "margin debt change over 3 months")):
        print(f"\nNasdaq Composite after each level of {label} (1998 on, known with a one-month delay):")
        print(bucket_table(avail[col], fwd_m).to_string())
    print("\nlatest margin debt:", md.dropna(subset=["yoy"]).tail(3).round(1).to_string())

    code = {"label": "leverage_cost_research.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}
    rows_f = [{"date": d.strftime("%Y-%m-%d"), "spread": round(float(v), 2)} for d, v in smooth.dropna().loc["2015-01-01":].items()]
    Path("leverage_cost_futures.json").write_text(json.dumps({"rows": rows_f, "meta": [code, {"label": "Input", "value": "Yahoo Finance: NQ=F, ES=F, ^NDX, ^GSPC, ^IRX, QQQ and SPY dividends"}]}, allow_nan=False))
    rows_m = [{"month": d.strftime("%Y-%m-%d"), "debit_bn": round(float(r.debit_bn), 1), "yoy": None if pd.isna(r.yoy) else round(float(r.yoy), 1),
               "chg3m": None if pd.isna(r.chg3m) else round(float(r.chg3m), 1)} for d, r in md.loc["2015-01-01":].iterrows()]
    Path("leverage_cost_margin.json").write_text(json.dumps({"rows": rows_m, "meta": [code, {"label": "Input", "value": FINRA_XLSX + " and Yahoo Finance index levels"}]}, allow_nan=False))


if __name__ == "__main__":
    main()
