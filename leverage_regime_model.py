#!/usr/bin/env python3
"""Leverage regime model: is leverage stretched, unwinding, or washed out?

Combines the two measures that held up in testing, using only information
that was available on each date:

  stretched   margin-debt growth over 12 months is in the top fifth of its own
              history up to that date (FINRA monthly, used one month late)
  unwinding   margin debt is lower than three months earlier, within a year of
              having been stretched
  washout     forced selling is widespread: at least WASHOUT_SHARE of a basket
              of large tech stocks had a hard fall on heavy volume in the last
              10 trading days (the same definition as the Hyperliquid marker)

Rules were fixed before looking at results and are tested on two halves of
history (1999-2012 and 2013 on). Research only; no trading.

    pip install yfinance pandas numpy openpyxl requests
    python leverage_regime_model.py
"""
import io
import json
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import yfinance as yf

FINRA_XLSX = "https://www.finra.org/sites/default/files/2021-03/margin-statistics.xlsx"
BASKET = ["MSFT", "AAPL", "INTC", "CSCO", "ORCL", "AMZN", "NVDA", "QCOM", "TXN", "ADBE", "AMD", "MU", "AMAT", "IBM", "ADI", "KLAC", "LRCX"]
STRETCH_PCT = 0.80
WASHOUT_SHARE = 0.30
FLUSH_SIGMAS, FLUSH_VOLUME = 2.0, 2.0
SPLIT = "2013-01-01"


def margin_debt() -> pd.DataFrame:
    book = pd.read_excel(io.BytesIO(requests.get(FINRA_XLSX, headers={"User-Agent": "Mozilla/5.0"}, timeout=60).content))
    book.columns = ["month", "debit", "a", "b"]
    m = book.assign(month=pd.to_datetime(book["month"])).set_index("month").sort_index()
    m.index = m.index + pd.offsets.MonthEnd(0)
    out = pd.DataFrame({"yoy": m["debit"].pct_change(12) * 100, "chg3m": m["debit"].pct_change(3) * 100})
    out["yoy_pct"] = out["yoy"].expanding(min_periods=24).rank(pct=True)  # rank within history so far
    out.index = out.index + pd.offsets.MonthEnd(1)  # published about three weeks later: usable from the next month end
    return out


def flush_share(close: pd.DataFrame, volume: pd.DataFrame) -> pd.Series:
    ret = close.pct_change()
    sigma = ret.rolling(60, min_periods=20).std().shift(1)
    vol_ratio = volume / volume.rolling(20, min_periods=10).mean().shift(1)
    flush = (ret <= -FLUSH_SIGMAS * sigma) & (vol_ratio >= FLUSH_VOLUME)
    recent = flush.rolling(10).max()
    live = close.notna().sum(axis=1)
    return (recent.sum(axis=1) / live).where(live >= 8)


def stats(equity: pd.Series) -> str:
    years = (equity.index[-1] - equity.index[0]).days / 365.25
    cagr = (equity.iloc[-1] / equity.iloc[0]) ** (1 / years) - 1
    dd = (equity / equity.cummax() - 1).min()
    return f"{cagr * 100:5.1f}% a year, worst fall {dd * 100:4.0f}%"


def main() -> None:
    raw = yf.download(BASKET + ["^IXIC"], start="1996-01-01", auto_adjust=True, progress=False)
    close, volume = raw["Close"], raw["Volume"]
    nas = close["^IXIC"].dropna()
    md = margin_debt().reindex(nas.index, method="ffill")
    share = flush_share(close[BASKET], volume[BASKET]).reindex(nas.index)

    stretched = md["yoy_pct"] >= STRETCH_PCT
    was_stretched = stretched.rolling(252, min_periods=1).max().astype(bool)
    unwinding = (md["chg3m"] < 0) & was_stretched & ~stretched
    washout = share >= WASHOUT_SHARE
    regime = pd.Series("calm", index=nas.index)
    regime[stretched] = "stretched"
    regime[unwinding] = "unwinding"
    regime[washout] = "washout"
    regime = regime[md["yoy_pct"].notna()]

    fwd = {n: nas.shift(-n) / nas - 1 for n in (63, 126, 252)}
    print("Nasdaq Composite after each regime (average return, share of times up):")
    for label, sl in (("1999-2012", slice(None, SPLIT)), ("2013 on", slice(SPLIT, None)), ("all", slice(None, None))):
        r = regime.loc[sl]
        rows = []
        for name in ("calm", "stretched", "unwinding", "washout"):
            idx = r.index[r == name]
            row = {"regime": name, "days": len(idx), "share": f"{len(idx) / len(r):.0%}"}
            for n, f in fwd.items():
                v = f.reindex(idx).dropna()
                row[f"next {n // 21}m"] = f"{v.mean() * 100:+.1f}% ({(v > 0).mean():.0%})" if len(v) else "n/a"
            rows.append(row)
        print(f"\n[{label}]\n" + pd.DataFrame(rows).to_string(index=False))

    # One fixed rule: hold the Nasdaq except while leverage is unwinding; a washout brings you back in.
    ret = nas.pct_change().fillna(0).reindex(regime.index)
    hold = (regime != "unwinding").astype(float).shift(1).fillna(1.0)  # act the day after
    for label, sl in (("1999-2012", slice(None, SPLIT)), ("2013 on", slice(SPLIT, None)), ("all", slice(None, None))):
        r, h = ret.loc[sl], hold.loc[sl]
        print(f"\n[{label}] buy and hold: {stats((1 + r).cumprod())} | step aside while unwinding: {stats((1 + r * h).cumprod())} | days out {1 - h.mean():.0%}")

    print("\nWashout episodes (first day of each, at least 60 days apart) and what followed:")
    days = regime.index[regime == "washout"]
    last = None
    for d in days:
        if last is None or (d - last).days > 60:
            f3, f12 = fwd[63].get(d), fwd[252].get(d)
            low = nas.loc[d:d + pd.Timedelta(days=90)].min() / nas.loc[d] - 1
            print(f"  {d.date()}  share {share.loc[d]:.0%}  next 3m {f3 * 100:+.0f}%  next 12m {('%+.0f%%' % (f12 * 100)) if pd.notna(f12) else 'n/a'}  lowest in 90d {low * 100:+.0f}%")
            last = d

    now = regime.index[-1]
    print(f"\nLatest ({now.date()}): regime {regime.iloc[-1]}; margin-debt growth {md['yoy'].iloc[-1]:.0f}% (rank {md['yoy_pct'].iloc[-1]:.0%} of history), "
          f"3-month change {md['chg3m'].iloc[-1]:+.1f}%, forced-selling share {share.iloc[-1]:.0%}")
    print("regime in each of the last 12 months:", regime.resample("ME").last().tail(12).to_dict())
    rows = [{"date": d.strftime("%Y-%m-%d"), "regime": regime.loc[d], "margin_yoy": round(float(md["yoy"].loc[d]), 1),
             "flush_share": None if pd.isna(share.loc[d]) else round(float(share.loc[d]), 3), "nasdaq": round(float(nas.loc[d]), 1)}
            for d in regime.loc["2015-01-01":].index]
    meta = [{"label": "leverage_regime_model.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}]
    Path("leverage_regime.json").write_text(json.dumps({"rows": rows, "meta": meta}, allow_nan=False))


if __name__ == "__main__":
    main()
