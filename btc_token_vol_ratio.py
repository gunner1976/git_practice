#!/usr/bin/env python3
"""Volatility of tokens relative to Bitcoin, and what it has predicted.

Metric: 30-day realised volatility of a token divided by Bitcoin's over the
same 30 days (annualised, from daily closes). 1.0 = as volatile as Bitcoin.

  eth_ratio      ETH vs BTC, Coinbase daily closes, from mid-2016
  basket_ratio   median ratio across a fixed basket of 11 tokens, Yahoo
                 Finance daily closes, from late 2017

Writes btc_token_vol_ratio.json and prints the trend and prediction tests.
Read-only research; no trading.

    pip install yfinance pandas numpy requests
    python btc_token_vol_ratio.py
"""
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests
import yfinance as yf

WINDOW = 30  # days in the volatility window
BASKET = ["ETH", "LTC", "XRP", "BNB", "ADA", "DOGE", "LINK", "TRX", "XLM", "BCH", "XMR"]  # all have data since Nov 2017
COINBASE = "https://api.exchange.coinbase.com/products/{}/candles"
CACHE = Path("hl_cache")


def coinbase_daily(product: str, start: str) -> pd.Series:
    """Daily UTC closes from Coinbase (300 candles per request), cached."""
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"coinbase_{product}.json"
    rows = {int(k): v for k, v in json.loads(path.read_text()).items()} if path.exists() else {}
    t = pd.Timestamp(max(rows) if rows else pd.Timestamp(start).timestamp(), unit="s")
    end = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
    while t < end:
        t1 = min(t + pd.Timedelta(days=299), end)
        r = requests.get(COINBASE.format(product), params={"granularity": 86400, "start": t.isoformat() + "Z", "end": t1.isoformat() + "Z"},
                         timeout=30, headers={"User-Agent": "research-script"})
        r.raise_for_status()
        for ts, _low, _high, _open, close, _vol in r.json():
            rows[int(ts)] = close
        t = t1 + pd.Timedelta(days=1)
        time.sleep(0.25)
    path.write_text(json.dumps(rows))
    s = pd.Series({pd.Timestamp(k, unit="s"): v for k, v in rows.items()}).sort_index()
    return s[s.index < end]  # drop the unfinished day


def realised_vol(px: pd.Series, window: int = WINDOW) -> pd.Series:
    r = np.log(px).diff()
    return r.rolling(window, min_periods=window).std() * np.sqrt(365) * 100


def buckets(signal: pd.Series, fwd: dict, step: int) -> pd.DataFrame:
    """Average of each forward measure by fifth of the signal, on non-overlapping dates."""
    df = pd.DataFrame({"sig": signal, **fwd}).dropna().iloc[::step]
    df["fifth"] = pd.qcut(df["sig"], 5, labels=["lowest", "second", "middle", "fourth", "highest"])
    agg = {"n": ("sig", "count"), "signal": ("sig", "mean")}
    for k in fwd:
        agg[k] = (k, "mean")
    return df.groupby("fifth", observed=True).agg(**agg).round(2)


def main() -> None:
    btc = coinbase_daily("BTC-USD", "2015-08-01")
    eth = coinbase_daily("ETH-USD", "2016-05-25")
    yahoo = yf.download(["BTC-USD"] + [f"{t}-USD" for t in BASKET], start="2014-09-01", auto_adjust=True, progress=False)["Close"]
    yahoo.columns = [c.replace("-USD", "") for c in yahoo.columns]
    yahoo = yahoo[yahoo.index < pd.Timestamp.now().normalize()]

    # Accuracy check: two independent sources for the same series.
    chk = pd.DataFrame({"cb": np.log(btc).diff(), "yh": np.log(yahoo["BTC"]).diff()}).dropna()
    print(f"BTC daily returns, Coinbase vs Yahoo: correlation {chk.cb.corr(chk.yh):.4f} over {len(chk)} days")
    v_cb, v_yh = realised_vol(btc), realised_vol(yahoo["BTC"])
    both = pd.DataFrame({"cb": v_cb, "yh": v_yh}).dropna()
    print(f"BTC 30-day volatility, Coinbase vs Yahoo: median absolute difference {(both.cb - both.yh).abs().median():.2f} points\n")

    vol_btc, vol_eth = realised_vol(btc), realised_vol(eth)
    eth_ratio = (vol_eth / vol_btc).dropna()
    yv = yahoo.apply(realised_vol)
    ratios = yv[BASKET].div(yv["BTC"], axis=0)
    basket_ratio = ratios.median(axis=1).dropna()

    # ---- trend --------------------------------------------------------------
    yearly = pd.DataFrame({"eth_ratio": eth_ratio.groupby(eth_ratio.index.year).median(),
                           "basket_ratio": basket_ratio.groupby(basket_ratio.index.year).median(),
                           "btc_vol": vol_btc.groupby(vol_btc.index.year).median(),
                           "eth_vol": vol_eth.groupby(vol_eth.index.year).median()}).round(2)
    print("Median by year:\n" + yearly.to_string())
    for name, s in (("eth_ratio", eth_ratio), ("basket_ratio", basket_ratio)):
        years = (s.index - s.index[0]).days / 365.25
        slope, intercept = np.polyfit(years, s.values, 1)
        print(f"{name}: trend {slope:+.3f} per year (from {intercept:.2f}); share of days above 1.0: {(s > 1).mean():.0%}; latest {s.iloc[-1]:.2f} on {s.index[-1].date()}")

    # ---- what the ratio predicted -------------------------------------------
    rel = np.log(eth / btc)  # ETH priced in BTC
    for n in (30, 90):
        fwd = {f"ETH vs BTC next {n}d %": (rel.shift(-n) - rel) * 100, f"ETH next {n}d %": (np.log(eth).shift(-n) - np.log(eth)) * 100,
               f"ratio {n}d later": eth_ratio.shift(-n)}
        print(f"\nBy fifth of the ETH/BTC volatility ratio, next {n} days (non-overlapping):\n" + buckets(eth_ratio, fwd, n).to_string())
    x = pd.DataFrame({"r": eth_ratio, "f": (rel.shift(-30) - rel)}).dropna().iloc[::30]
    print(f"correlation of ratio with ETH-vs-BTC return over the next 30 days: {x.r.corr(x.f):.2f} (n={len(x)})")

    # ---- does Bitcoin's volatility lead the tokens'? ---------------------------
    print("\nCorrelation of 30-day changes in volatility, BTC vs ETH, shifted (positive = BTC first):")
    d_b, d_e = vol_btc.diff(30), vol_eth.diff(30)
    for k in (-30, -14, -7, 0, 7, 14, 30):
        print(f"  {k:+3d} days: {d_b.corr(d_e.shift(-k)):.2f}")
    fwd = {"ETH vol next 30d": vol_eth.shift(-30), "BTC vol next 30d": vol_btc.shift(-30), "ETH vs BTC next 30d %": (rel.shift(-30) - rel) * 100,
           "ETH vs BTC next 90d %": (rel.shift(-90) - rel) * 100}
    print("\nBy fifth of Bitcoin's own 30-day volatility (non-overlapping 30-day steps):\n" + buckets(vol_btc.reindex(eth_ratio.index), fwd, 30).to_string())
    x = pd.DataFrame({"now": vol_btc, "eth_next": vol_eth.shift(-30), "eth_now": vol_eth}).dropna().iloc[::30]
    print(f"BTC vol now vs ETH vol over the next 30 days: correlation {x.now.corr(x.eth_next):.2f}; ETH's own vol now vs its next 30 days: {x.eth_now.corr(x.eth_next):.2f}")

    out = pd.DataFrame({"eth_ratio": eth_ratio, "basket_ratio": basket_ratio, "btc_vol": vol_btc, "eth_vol": vol_eth}).loc["2016-07-01":].dropna(subset=["eth_ratio"])
    rows = [{"date": d.strftime("%Y-%m-%d"), "eth_ratio": round(float(r.eth_ratio), 3),
             "basket_ratio": None if pd.isna(r.basket_ratio) else round(float(r.basket_ratio), 3),
             "btc_vol": round(float(r.btc_vol), 1), "eth_vol": round(float(r.eth_vol), 1)} for d, r in out.iterrows()]
    meta = [{"label": "btc_token_vol_ratio.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
            {"label": "Input", "value": "Coinbase daily closes for BTC-USD and ETH-USD; Yahoo Finance daily closes for the token basket"}]
    Path("btc_token_vol_ratio.json").write_text(json.dumps({"rows": rows, "meta": meta}, allow_nan=False))


if __name__ == "__main__":
    main()
