#!/usr/bin/env python3
"""Daily record of AI model prices from OpenRouter's public model list.

Appends one row per model to ai_token_prices.csv with that day's price per
million tokens and whether the model is open-weights. No account needed.
Run once a day; a second run on the same day replaces that day's rows.

    python ai_token_prices.py
"""
import csv
import time
from pathlib import Path

import requests

URL = "https://openrouter.ai/api/v1/models"
OUT = Path("ai_token_prices.csv")
FIELDS = ["date", "model", "lab", "open_weights", "input_usd_per_m", "output_usd_per_m", "context_tokens", "released"]


def main() -> None:
    data = requests.get(URL, timeout=60, headers={"User-Agent": "research-script"}).json()["data"]
    today = time.strftime("%Y-%m-%d", time.gmtime())
    rows = []
    for m in data:
        p = m.get("pricing") or {}
        try:
            inp, out = float(p["prompt"]) * 1e6, float(p["completion"]) * 1e6
        except (KeyError, TypeError, ValueError):
            continue
        if inp < 0 or out < 0 or (inp == 0 and out == 0):  # routers and free promotional tiers
            continue
        rows.append({"date": today, "model": m["id"], "lab": m["id"].split("/")[0], "open_weights": int(bool(m.get("is_open_weight"))),
                     "input_usd_per_m": round(inp, 4), "output_usd_per_m": round(out, 4), "context_tokens": m.get("context_length"),
                     "released": time.strftime("%Y-%m-%d", time.gmtime(m["created"])) if m.get("created") else ""})
    old = []
    if OUT.exists():
        with OUT.open() as fh:
            old = [r for r in csv.DictReader(fh) if r["date"] != today]
    with OUT.open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(old)
        w.writerows(sorted(rows, key=lambda r: r["model"]))
    n_open = sum(r["open_weights"] for r in rows)
    print(f"{today}: recorded {len(rows)} priced models ({n_open} open-weights, {len(rows) - n_open} closed); {len({r['date'] for r in old}) + 1} day(s) on file")


if __name__ == "__main__":
    main()
