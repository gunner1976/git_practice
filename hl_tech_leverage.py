#!/usr/bin/env python3
"""Leverage and liquidation indicator for tech stock perps on Hyperliquid.

For each market it pulls the hourly funding-rate history and daily candles
(both public, no key needed) and derives:

  funding_apr   7-day average funding rate, annualised. What leveraged longs
                pay shorts to stay in; high = crowded longs.
  funding_pct   where today's funding_apr sits in that market's own history.
  flush         a day when price fell hard on heavy volume (forced selling).

Hyperliquid serves no open-interest history, so each run also appends the
current open interest to hl_tech_oi_log.csv; the history builds from there.

Writes hl_tech_leverage.json (daily composite), hl_tech_markets.json (latest
per market). Read-only: no orders, no wallet.

    python hl_tech_leverage.py
"""
import csv
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from hyperliquid.info import Info
from hyperliquid.utils.error import ClientError

DEX = "xyz"
MARKETS = ["xyz:SOXL", "xyz:NVDA", "xyz:MU", "xyz:TSM", "xyz:AMD", "xyz:AVGO", "xyz:SMH", "xyz:XYZ100", "xyz:TSLA"]
HOURS_PER_YEAR = 24 * 365
FLUSH_DROP_SIGMAS = 2.0  # daily fall of at least this many trailing standard deviations
FLUSH_VOLUME_MULT = 2.0  # on at least this multiple of the trailing 20-day average volume
OI_LOG = Path("hl_tech_oi_log.csv")
CACHE = Path("hl_cache")


def post_paced(info: Info, payload: dict):
    """POST /info, backing off when the API rate-limits (HTTP 429)."""
    for attempt in range(8):
        try:
            return info.post("/info", payload)
        except ClientError as e:
            if e.status_code != 429:
                raise
            time.sleep(15 * (attempt + 1))
    raise SystemExit("Hyperliquid kept rate-limiting; try again in a few minutes.")


def funding_history(info: Info, coin: str) -> pd.Series:
    """Hourly funding rate since the market listed.

    The API pages 500 rows at a time and is rate-limited, so rows are cached in
    hl_cache/ and later runs only fetch what is new.
    """
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"funding_{coin.replace(':', '_')}.json"
    rows = json.loads(path.read_text()) if path.exists() else []
    start = rows[-1][0] + 1 if rows else 0
    while True:
        page = post_paced(info, {"type": "fundingHistory", "coin": coin, "startTime": start})
        if not page:
            break
        rows += [[r["time"], float(r["fundingRate"])] for r in page]
        path.write_text(json.dumps(rows))
        if len(page) < 500:
            break
        start = page[-1]["time"] + 1
        time.sleep(2.5)
    s = pd.Series({pd.Timestamp(t, unit="ms"): v for t, v in rows})
    return s[~s.index.duplicated()].sort_index()


def daily_candles(info: Info, coin: str) -> pd.DataFrame:
    raw = info.candles_snapshot(coin, "1d", 0, int(time.time() * 1000))
    df = pd.DataFrame({"close": [float(c["c"]) for c in raw], "volume": [float(c["v"]) * float(c["c"]) for c in raw]},
                      index=pd.to_datetime([c["t"] for c in raw], unit="ms").normalize())
    return df[~df.index.duplicated()]


def main() -> None:
    info = Info(skip_ws=True, perp_dexs=["", DEX])
    meta, ctxs = info.post("/info", {"type": "metaAndAssetCtxs", "dex": DEX})
    ctx = {a["name"]: c for a, c in zip(meta["universe"], ctxs)}
    markets = [m for m in MARKETS if m in ctx]

    per_market, daily = [], {}
    for coin in markets:
        f = funding_history(info, coin)
        px = daily_candles(info, coin)
        today = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
        f, px = f[f.index < today], px[px.index < today]  # drop the unfinished day
        apr = (f.resample("1D").mean() * HOURS_PER_YEAR * 100).rolling(7, min_periods=3).mean()
        ret = px["close"].pct_change()
        sigma = ret.rolling(60, min_periods=20).std().shift(1)
        vol_ratio = px["volume"] / px["volume"].rolling(20, min_periods=10).mean().shift(1)
        flush = (ret <= -FLUSH_DROP_SIGMAS * sigma) & (vol_ratio >= FLUSH_VOLUME_MULT)
        d = pd.DataFrame({"apr": apr, "close": px["close"], "ret": ret, "flush": flush, "volume": px["volume"]}).dropna(subset=["apr"])
        d["pct"] = d["apr"].rank(pct=True) * 100
        daily[coin] = d
        c = ctx[coin]
        oi_usd = float(c["openInterest"]) * float(c["markPx"])
        last = d.iloc[-1]
        per_market.append({
            "market": coin.split(":")[1],
            "price": round(float(c["markPx"]), 2),
            "open_interest_usd_m": round(oi_usd / 1e6, 1),
            "funding_apr": round(float(last["apr"]), 0),
            "funding_pct": round(float(last["pct"]), 0),
            "funding_apr_now": round(float(c["funding"]) * HOURS_PER_YEAR * 100, 0),
            "flush_days_30d": int(d["flush"].tail(30).sum()),
            "last_flush": d.index[d["flush"]][-1].strftime("%Y-%m-%d") if d["flush"].any() else None,
            "history_days": int(len(d)),
        })
        time.sleep(0.2)

    # Composite: average across markets that have data that day.
    apr = pd.DataFrame({k: v["apr"] for k, v in daily.items()})
    pct = pd.DataFrame({k: v["pct"] for k, v in daily.items()})
    flush = pd.DataFrame({k: v["flush"] for k, v in daily.items()}).fillna(False).astype(bool)
    comp = pd.DataFrame({
        "funding_apr": apr.mean(axis=1),
        "funding_pct": pct.mean(axis=1),
        "markets": apr.notna().sum(axis=1),
        "flush_markets": flush.sum(axis=1),
        "soxl": daily["xyz:SOXL"]["close"] if "xyz:SOXL" in daily else np.nan,
    }).dropna(subset=["funding_apr"])
    comp = comp[comp["markets"] >= 3]
    rows = [{"date": d.strftime("%Y-%m-%d"), "funding_apr": round(r.funding_apr, 1), "funding_pct": round(r.funding_pct, 0),
             "markets": int(r.markets), "flush_markets": int(r.flush_markets),
             "soxl": None if pd.isna(r.soxl) else round(float(r.soxl), 2)} for d, r in comp.iterrows()]

    # Open interest has no history endpoint: log today's reading.
    new = not OI_LOG.exists()
    with OI_LOG.open("a", newline="") as fh:
        w = csv.writer(fh)
        if new:
            w.writerow(["timestamp_utc", "market", "open_interest", "mark_price", "open_interest_usd"])
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        for coin in markets:
            c = ctx[coin]
            w.writerow([now, coin.split(":")[1], c["openInterest"], c["markPx"], round(float(c["openInterest"]) * float(c["markPx"]), 0)])

    code = {"label": "hl_tech_leverage.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}
    src = {"label": "Input", "value": "Hyperliquid public API: fundingHistory, candleSnapshot and metaAndAssetCtxs for the xyz stock-perp venue"}
    Path("hl_tech_leverage.json").write_text(json.dumps({"rows": rows, "meta": [code, src]}, allow_nan=False))
    Path("hl_tech_markets.json").write_text(json.dumps({"rows": per_market, "meta": [code, src]}, allow_nan=False))
    print(pd.DataFrame(per_market).to_string(index=False))
    c = pd.DataFrame(rows)
    print(f"\ncomposite: {len(c)} days, {c.date.iloc[0]} to {c.date.iloc[-1]}")
    print(c.tail(6).to_string(index=False))
    print("funding_apr quantiles:", c.funding_apr.quantile([.1, .5, .9]).round(0).to_dict())
    print("days with 3+ markets flushing:", c[c.flush_markets >= 3][["date", "flush_markets", "funding_apr", "soxl"]].to_string(index=False))


if __name__ == "__main__":
    main()
