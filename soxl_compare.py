#!/usr/bin/env python3
"""Compare the SOXL price with the traced net-leverage series.

Writes soxl.json (daily adjusted close), soxl_agreement.json (how often the two
moved the same way) and soxl_leadlag.json (which moves first) for the dashboard. Needs net_leverage_traced.json.

    pip install yfinance pandas numpy
    python soxl_compare.py
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import yfinance as yf

START = "2022-01-01"
WINDOWS = {"1 week": 5, "4 weeks": 20, "13 weeks": 63}  # trading days


def main() -> None:
    traced = pd.DataFrame(json.loads(Path("net_leverage_traced.json").read_text())["rows"])
    lev = traced.assign(date=pd.to_datetime(traced["date"])).set_index("date")["net_leverage"]
    soxl = yf.download("SOXL", start="2021-12-01", auto_adjust=True, progress=False)["Close"].squeeze().dropna()
    both = pd.DataFrame({"soxl": soxl, "lev": lev.reindex(soxl.index, method="ffill")}).loc[START:lev.index[-1]].dropna()

    rows = []
    for label, n in WINDOWS.items():
        d = pd.DataFrame({"s": both["soxl"].pct_change(n), "l": both["lev"].diff(n)}).dropna().iloc[::n]  # non-overlapping
        big = d[d["l"].abs() >= 2]  # periods where leverage moved at least 2 points
        rows.append({
            "window": label,
            "periods": int(len(d)),
            "same_direction_pct": round(float((np.sign(d["s"]) == np.sign(d["l"])).mean() * 100), 0),
            "big_moves": int(len(big)),
            "same_direction_big_pct": round(float((np.sign(big["s"]) == np.sign(big["l"])).mean() * 100), 0),
            "change_correlation": round(float(np.corrcoef(d["s"], d["l"])[0, 1]), 2),
        })
    # Lead/lag: correlate SOXL's weekly log return with the weekly change in net
    # leverage k weeks later (k > 0: SOXL moved first; k < 0: leverage moved first).
    weekly = both.resample("W-FRI").last().dropna()
    ws, wl = np.log(weekly["soxl"]).diff(), weekly["lev"].diff()
    lag_rows = []
    for k in range(-6, 7):
        pair = pd.DataFrame({"s": ws, "l": wl.shift(-k)}).dropna()
        lag_rows.append({
            "lag_weeks": k,
            "order": "same week" if k == 0 else (f"SOXL {k} wk earlier" if k > 0 else f"leverage {-k} wk earlier"),
            "correlation": round(float(np.corrcoef(pair["s"], pair["l"])[0, 1]), 2),
            "weeks": int(len(pair)),
        })
    lag_meta = [{"label": "soxl_compare.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}]
    Path("soxl_leadlag.json").write_text(json.dumps({"rows": lag_rows, "meta": lag_meta}, allow_nan=False))
    print(pd.DataFrame(lag_rows).to_string(index=False))
    # Does last week's SOXL move add anything once this week's is known?
    reg = pd.DataFrame({"l": wl, "s0": ws, "s1": ws.shift(1), "l1": wl.shift(1)}).dropna()
    for cols in (["s0"], ["s0", "s1"], ["l1"], ["l1", "s1"]):
        design = np.column_stack([reg[cols].values, np.ones(len(reg))])
        resid = reg["l"].values - design @ np.linalg.lstsq(design, reg["l"].values, rcond=None)[0]
        print(cols, "R2", round(1 - resid.var() / reg["l"].var(), 3))
    level_corr = float(np.corrcoef(np.log(both["soxl"]), both["lev"])[0, 1])
    code = {"label": "soxl_compare.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"}
    src = {"label": "Input", "value": "Yahoo Finance adjusted closes for SOXL; net_leverage_traced.json (traced from a chart image)"}
    price_rows = [{"date": d.strftime("%Y-%m-%d"), "soxl": round(float(v), 2)} for d, v in soxl.loc[START:].items()]
    Path("soxl.json").write_text(json.dumps({"rows": price_rows, "meta": [code, src]}, allow_nan=False))
    Path("soxl_agreement.json").write_text(json.dumps({"rows": rows, "meta": [code, src, {"label": "Level correlation (log price)", "value": f"{level_corr:.2f}"}]}, allow_nan=False))
    print(pd.DataFrame(rows).to_string(index=False))
    print("level correlation (log price):", round(level_corr, 2), "| latest", price_rows[-1])
    for a, b in (("2022-01-03", "2022-10-14"), ("2022-10-14", "2023-07-28"), ("2025-02-19", "2025-04-08"), ("2025-04-08", "2026-05-29"), ("2026-05-29", "2026-08-14"), ("2026-10-01", "2026-11-20")):
        s0, s1, l0, l1 = soxl.asof(pd.Timestamp(a)), soxl.asof(pd.Timestamp(b)), lev.asof(pd.Timestamp(a)), lev.asof(pd.Timestamp(b))
        print(f"{a} -> {b}: SOXL {s0:.2f} -> {s1:.2f} ({(s1 / s0 - 1) * 100:+.0f}%), net leverage {l0:.0f} -> {l1:.0f}")


if __name__ == "__main__":
    main()
