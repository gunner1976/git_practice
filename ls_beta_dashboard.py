#!/usr/bin/env python3
"""Proxy for long/short equity fund net exposure: EWMA beta of a basket of
public long/short funds against the S&P 500 and against an AI stock basket.

Writes ls_beta.json ({rows, meta}) for the dashboard; --plot also shows the chart.

    pip install yfinance pandas numpy matplotlib
    python ls_beta_dashboard.py [--plot]
"""
import json
import sys
from pathlib import Path

import pandas as pd
import yfinance as yf

START_DATE = "2021-11-01"  # two months of warm-up before the first plotted day
PLOT_START = "2022-01-01"
LS_FUNDS = ["BPLSX", "GOGFX", "JHEQX", "QAI", "BPIRX", "CPLSX"]
AI_BASKET = ["NVDA", "MSFT", "GOOGL", "AMZN", "META", "AVGO", "TSM", "AMD"]
EWMA_HALFLIFE = 12  # trading days
WASHOUT_THRESHOLD = 50.0  # percent


def ewma_beta(y: pd.Series, x: pd.Series) -> pd.Series:
    return y.ewm(halflife=EWMA_HALFLIFE).cov(x) / x.ewm(halflife=EWMA_HALFLIFE).var() * 100.0


def build() -> dict:
    tickers = sorted(set(LS_FUNDS + AI_BASKET + ["SPY"]))
    raw = yf.download(tickers, start=START_DATE, auto_adjust=True, progress=False)
    prices = raw["Close"] if isinstance(raw.columns, pd.MultiIndex) else raw
    funds = [t for t in LS_FUNDS if t in prices.columns and prices[t].notna().sum() > 250]
    if not funds:
        raise SystemExit("No long/short fund tickers downloaded.")
    # Mutual fund NAVs post after the close; drop days where the funds have no price yet.
    prices = prices.dropna(subset=funds + ["SPY"])
    rets = prices.pct_change().dropna(how="all")

    df = pd.DataFrame({
        "ls": rets[funds].mean(axis=1),
        "spy": rets["SPY"],
        "ai": rets[[t for t in AI_BASKET if t in rets.columns]].mean(axis=1),
    }).dropna()
    df["beta_sp500"] = ewma_beta(df["ls"], df["spy"])
    df["beta_ai"] = ewma_beta(df["ls"], df["ai"])
    out = df.loc[PLOT_START:]

    rows = [
        {"date": d.strftime("%Y-%m-%d"), "beta_sp500": round(r.beta_sp500, 2), "beta_ai": round(r.beta_ai, 2)}
        for d, r in out.iterrows()
    ]
    fund_rows = []
    for t in funds:
        b = ewma_beta(rets[t], rets["SPY"]).loc[PLOT_START:]
        fund_rows.append({"fund": t, "beta_sp500": round(b.iloc[-1], 1), "beta_5d_ago": round(b.iloc[-6], 1),
                          "low_since_2022": round(b.min(), 1), "high_since_2022": round(b.max(), 1)})
    meta = [
        {"label": "ls_beta_dashboard.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
        {"label": "Input", "value": "Yahoo Finance daily adjusted closes via yfinance"},
        {"label": "Funds", "value": ", ".join(funds)},
        {"label": "AI basket", "value": ", ".join(AI_BASKET)},
        {"label": "EWMA half-life", "value": f"{EWMA_HALFLIFE} trading days"},
    ]
    return {"series": {"rows": rows, "meta": meta}, "funds": {"rows": fund_rows, "meta": meta}, "frame": out}


def plot(out: pd.DataFrame) -> None:
    import matplotlib.pyplot as plt

    plt.style.use("dark_background")
    fig, ax = plt.subplots(figsize=(12, 6))
    ax.plot(out.index, out["beta_sp500"], color="#1e90ff", label="vs S&P 500")
    ax.plot(out.index, out["beta_ai"], color="#ffb000", label="vs AI basket")
    ax.axhline(WASHOUT_THRESHOLD, color="#ff5555", linestyle="--", label=f"{WASHOUT_THRESHOLD:.0f}% line")
    ax.set_title("Long/short fund basket: EWMA beta (%)")
    ax.legend(frameon=False)
    plt.tight_layout()
    plt.show()


if __name__ == "__main__":
    result = build()
    Path("ls_beta.json").write_text(json.dumps(result["series"], allow_nan=False))
    Path("ls_beta_funds.json").write_text(json.dumps(result["funds"], allow_nan=False))
    last = result["series"]["rows"][-1]
    print(f"{last['date']}: beta vs S&P 500 {last['beta_sp500']}%, vs AI basket {last['beta_ai']}%")
    if "--plot" in sys.argv:
        plot(result["frame"])
