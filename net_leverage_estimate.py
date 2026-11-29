#!/usr/bin/env python3
"""Daily public-market estimate of long/short net leverage.

A linear fit of the traced net-leverage series on the prices of two ETFs
(BOTZ and HYG). Coefficients are fitted only on data before FIT_END so the
period after it is an out-of-sample test. Writes net_leverage_estimate.json.

    pip install yfinance pandas numpy
    python net_leverage_estimate.py            # needs net_leverage_traced.json
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import yfinance as yf

TICKERS = ["BOTZ", "HYG"]
FIT_END = "2024-07-01"
START = "2022-01-01"


def main() -> None:
    traced = pd.DataFrame(json.loads(Path("net_leverage_traced.json").read_text())["rows"])
    y = traced.assign(date=pd.to_datetime(traced["date"])).set_index("date")["net_leverage"]
    px = yf.download(TICKERS, start="2021-12-01", auto_adjust=True, progress=False)["Close"][TICKERS].dropna()

    x_at_y = px.reindex(y.index, method="ffill")
    train = y.index < FIT_END
    design = np.column_stack([x_at_y.values, np.ones(len(y))])
    coef = np.linalg.lstsq(design[train], y.values[train], rcond=None)[0]
    fitted = pd.Series(design @ coef, index=y.index)

    def score(mask):
        err = fitted[mask] - y[mask]
        return float(np.corrcoef(fitted[mask], y[mask])[0, 1]), float(np.sqrt((err**2).mean()))

    est = (px @ coef[:2] + coef[2]).loc[START:]
    rows = [{"date": d.strftime("%Y-%m-%d"), "estimate": round(float(v), 1)} for d, v in est.items()]
    (c_in, e_in), (c_out, e_out) = score(train), score(~train)
    formula = f"{coef[0]:.3f} x BOTZ + {coef[1]:.3f} x HYG + {coef[2]:.2f}"
    meta = [
        {"label": "net_leverage_estimate.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
        {"label": "Formula", "value": formula + " (adjusted closes from Yahoo Finance)"},
        {"label": f"Fit before {FIT_END}", "value": f"correlation {c_in:.2f}, typical error {e_in:.1f} points"},
        {"label": f"Test from {FIT_END}", "value": f"correlation {c_out:.2f}, typical error {e_out:.1f} points"},
        {"label": "Input", "value": "net_leverage_traced.json (traced from a chart image) and Yahoo Finance prices"},
    ]
    Path("net_leverage_estimate.json").write_text(json.dumps({"rows": rows, "meta": meta}, allow_nan=False))
    print(formula)
    print(f"fit: corr {c_in:.2f}, RMSE {e_in:.1f} | test: corr {c_out:.2f}, RMSE {e_out:.1f}")
    print(f"latest {rows[-1]}")
    for d in ("2022-10-14", "2025-04-08", "2026-05-29", "2026-11-20"):
        ts = pd.Timestamp(d)
        print(d, "estimate", round(float(est.asof(ts)), 1), "traced", float(y.asof(ts)))
    chg_e, chg_y = fitted.diff(20), y.diff(20)
    ok = chg_e.notna()
    print("20-point change corr:", round(float(np.corrcoef(chg_e[ok], chg_y[ok])[0, 1]), 2))


if __name__ == "__main__":
    main()
