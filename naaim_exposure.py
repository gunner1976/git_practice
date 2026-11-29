#!/usr/bin/env python3
"""NAAIM Exposure Index: weekly survey of active managers' US equity exposure.

Downloads NAAIM's "data since inception" spreadsheet plus the newest weeks from
its public table, and writes naaim.json ({rows, meta}) for the dashboard.

    pip install pandas openpyxl requests
    python naaim_exposure.py
"""
import io
import json
import re
from pathlib import Path

import pandas as pd
import requests

MEDIA_SEARCH = "https://naaim.org/wp-json/wp/v2/media?search=USE_Data&per_page=5&orderby=date&order=desc"
TABLE_URL = "https://index.naaim.org/embeddable/table"
HEADERS = {"User-Agent": "Mozilla/5.0"}
START = "2022-01-01"


def fetch() -> tuple[pd.DataFrame, str]:
    media = requests.get(MEDIA_SEARCH, headers=HEADERS, timeout=30).json()
    xlsx_url = next(m["source_url"] for m in media if m["source_url"].endswith(".xlsx"))
    book = pd.read_excel(io.BytesIO(requests.get(xlsx_url, headers=HEADERS, timeout=60).content))
    hist = pd.DataFrame({
        "date": pd.to_datetime(book["Date"]),
        "naaim": book["NAAIM Number"],
        "q1": book["Quart 1 (25% at/below)"],
        "median": book["Quart 2 (median)"],
        "q3": book["Quart 3 (25% at/above)"],
    })
    # The public table carries weeks newer than the spreadsheet.
    html = requests.get(TABLE_URL, headers=HEADERS, timeout=30).text
    recent = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        cells = [re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) >= 6 and re.fullmatch(r"\d{2}/\d{2}/\d{4}", cells[0]):
            recent.append({"date": pd.to_datetime(cells[0], format="%m/%d/%Y"), "naaim": float(cells[1]),
                           "q1": float(cells[3]), "median": float(cells[4]), "q3": float(cells[5])})
    df = pd.concat([hist, pd.DataFrame(recent)]).drop_duplicates("date", keep="last").sort_values("date")
    df["avg4"] = df["naaim"].rolling(4).mean()
    return df[df["date"] >= START].dropna(subset=["naaim"]), xlsx_url


if __name__ == "__main__":
    df, xlsx_url = fetch()
    rows = [{"date": r.date.strftime("%Y-%m-%d"), "naaim": round(r.naaim, 2), "avg4": round(r.avg4, 2),
             "q1": round(r.q1, 2), "median": round(r["median"], 2), "q3": round(r.q3, 2)} for _, r in df.iterrows()]
    meta = [
        {"label": "naaim_exposure.py", "value": Path(__file__).read_text(), "type": "code", "lang": "python"},
        {"label": "Input", "value": f"{xlsx_url} and {TABLE_URL}"},
    ]
    Path("naaim.json").write_text(json.dumps({"rows": rows, "meta": meta}, allow_nan=False))
    print(f"{len(rows)} weeks, {rows[0]['date']} to {rows[-1]['date']}: latest {rows[-1]['naaim']}, 4-week average {rows[-1]['avg4']}")
