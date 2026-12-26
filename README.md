# git_practice

## hl_partial_tp.py — partial take-profits on Hyperliquid perp positions

Reads your open perp positions (MetaMask Perps positions live on Hyperliquid),
works out the price at which return on margin reaches a threshold, and places a
reduce-only take-profit trigger order for a small fraction of each position.

**It is a dry run unless you pass `--execute` and type a confirmation.** In dry
run no private key is read and nothing is signed.

### Setup

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then edit .env
```

### Usage

```bash
# 1. Read-only: positions (asset, side, size, entry, mark, leverage, margin, uPnL, ROE %, liquidation price and distance)
python hl_partial_tp.py --positions-only

# 2. Dry run: show the orders it would place (default +100 % on margin, 1 % of size)
python hl_partial_tp.py

# 3. Place them (asks you to type "yes" first)
python hl_partial_tp.py --execute

# 4. Re-arm mode: keep running, place the next level after each fill
python hl_partial_tp.py --execute --watch
```

| Option | Default | Meaning |
|---|---|---|
| `--threshold PCT` | 100 | Return on margin per level, percent |
| `--fraction PCT` | 1 | Percent of *current* position size per order |
| `--fee-mode none\|exit\|roundtrip` | exit | Move the target so the return is net of fees |
| `--taker-fee-bps BPS` | from API | Override the fee rate used for that |
| `--limit-slippage PCT` | off | Use TP-limit with the limit this far through the trigger, instead of TP-market |
| `--bump-to-min` | off | If the fraction is under the $10 minimum, use the minimum size instead of skipping |
| `--coins BTC ETH` | all | Only these assets |
| `--dex NAME` | main only | Also scan a HIP-3 builder-deployed perp dex (repeatable) |
| `--watch`, `--interval SEC` | off, 30 | Re-arm loop |
| `--testnet` | off | Use Hyperliquid testnet |

### How the target is calculated

Margin is taken as entry notional / leverage, the same basis Hyperliquid uses
for its ROE figure. Level `n` (1, 2, 3 …) is `n × threshold`:

- Long: `entry × (1 + n·threshold/leverage)`
- Short: `entry × (1 − n·threshold/leverage)`

With `--fee-mode exit` the price is moved slightly further so the return is
still the threshold after the closing taker fee; `roundtrip` also charges the
position an entry fee at the same rate. The rate is your own taker rate from
the API (`userCrossRate`). It does not know about fees MetaMask added when you
opened the position, or the higher fees on HIP-3 markets; use
`--taker-fee-bps` to be more conservative.

Prices are rounded to Hyperliquid's tick rules (5 significant figures, at most
`6 − szDecimals` decimals) and sizes are rounded **down** to `szDecimals`.

Things it will tell you instead of placing an order:

- The fraction is below the **$10 minimum order value** or below one lot. It
  prints the minimum size and what percent of the position that is.
- The mark price is already past a level: it uses the next level that is still
  ahead.
- A short whose target would be at or below zero (for example 1x short, +100 %).
- A take-profit is already resting at that trigger price (so re-running does
  not stack duplicates).

### How these orders fill (read this)

- The trigger watches the **mark price**, not the last trade.
- When it triggers, the order is sent to the book. A **TP-market** order (the
  default here) is an aggressive limit order with a **10 % slippage
  tolerance**: it normally fills immediately, at whatever the book offers
  within that band. In a thin book you can fill worse than the trigger price.
- A **TP-limit** order (`--limit-slippage`) will not fill worse than its limit
  price. If the market moves through the limit before it fills, it **rests on
  the book unfilled** and may never fill if price does not come back.
- Either way, a trigger order is not a guaranteed fill at the trigger price.
  On a fast spike and reversal the mark can touch the trigger and the fill can
  happen at a different price, partially, or (limit) not at all.
- Orders are `reduce-only` with a fixed size, so they can only shrink the
  position. If you close the position yourself, leftover orders are cancelled
  by the exchange or rejected when they trigger.

### Re-arm mode (`--watch`)

After level 1 fills, the tool places level 2 (+200 % on margin, for 1 % of the
now-smaller position), and so on. You confirm once by typing `watch`; after
that it places orders without asking, until you stop it with Ctrl-C.

- Progress is kept in `.hl_tp_state.json` so a level that already filled is
  not placed again when price retraces. Running without `--watch` uses the same
  file, so running it from time to time by hand works too.
- If the entry price, side or leverage of a position changes (you added to it,
  flipped it, changed leverage), the ladder restarts from level 1 and the
  tool's own stale order is cancelled.
- If three orders in a row end without filling, it stops re-arming that asset
  and says so.
- It only runs while the process runs. Orders already placed stay on the
  exchange when it stops.

### Creating the API (agent) wallet

An API wallet can place and cancel orders for your account but **cannot
withdraw funds**. Use one instead of your MetaMask key.

1. Open <https://app.hyperliquid.xyz> and connect the **same MetaMask account**
   you use for MetaMask Perps. Check that your positions show up; if they do
   not, that address is not the one holding them.
2. Go to **More → API** (<https://app.hyperliquid.xyz/API>).
3. Enter a name (for example `partial-tp`) and click **Generate**. This creates
   a new address and private key in your browser.
4. Choose how long it stays valid (the maximum is 180 days), click
   **Authorize API Wallet**, and sign the request in MetaMask.
5. Copy the private key that is shown — it is shown once — into `.env` as
   `HL_AGENT_PRIVATE_KEY`. Put your MetaMask account address (not the API
   wallet address) in `HL_ACCOUNT_ADDRESS`.

Notes:

- `.env` is git-ignored. Keep it readable only by you: `chmod 600 .env`.
- The tool never prints the key. It prints only the API wallet's address.
- To revoke the wallet, remove it on the same API page. Authorizing a new
  wallet with the same name replaces the old one. Do not reuse an old key
  after it expires or is removed.
- Menu labels in the Hyperliquid app change from time to time; the page URL
  above is the stable way in.

### SDK calls used

Checked against `hyperliquid-python-sdk` 0.24.0.

| Purpose | Call |
|---|---|
| Positions | `Info.user_state(address, dex="")` → `assetPositions[].position` (`szi`, `entryPx`, `leverage.value`, `marginUsed`, `unrealizedPnl`, `returnOnEquity`) |
| Mark price, `szDecimals` | `metaAndAssetCtxs` via `Info.post` |
| Open orders | `Info.frontend_open_orders(address, dex="")` |
| Fee rate | `Info.user_fees(address)` → `userCrossRate` |
| Order status | `Info.query_order_by_oid(address, oid)` |
| Place TP | `Exchange.order(coin, is_buy, sz, limit_px, {"trigger": {"triggerPx": px, "isMarket": True, "tpsl": "tp"}}, reduce_only=True, cloid=...)` |
| Cancel | `Exchange.cancel(coin, oid)` |
| Signing with an API wallet | `Exchange(wallet, base_url, account_address=<your account>)` |

### Tests

```bash
pip install pytest && python -m pytest tests
```

### Not tested

Reading positions and planning were run against live mainnet data. **Sending
orders was not**: there was no funded account to sign with. Run it on a single
small position first (`--coins X --execute`) and check the order in the
Hyperliquid app before using it more widely.

## hl_wick_trader.py — buy sharp drops, sell sharp spikes

Watches 1-minute candles. A candle is a signal when its open-to-close move is
at least `--multiple` (default 3) times the average move of the previous
`--lookback` (default 10) candles, and at least `--min-move` (default 0.3 %).
Ten seconds into the next minute (`--delay`) it places a limit order at the
signal candle's closing price and cancels it after `--order-ttl` seconds
(default 40) if it has not filled.

The candle's volume must also be at least `--vol-multiple` (default 3) times
the average volume of those previous candles; `--vol-multiple 0` ignores
volume.

At each signal it also reads the order book and prints the **bid share**: bids
as a percent of all resting size within `--book-depth` (default 0.5 %) of the
mid price. 50 % is balanced. `--min-bid-share 40` skips a buy when bids are
below 40 %. This is a single snapshot of the top 20 levels per side; resting
orders can be pulled at any moment, and there is no historical book data, so
the backtest cannot tell you whether this filter helps.

- **Down candle → buy** `--buy-usd` (default $25) worth.
- **Up candle → sell**, but only lots this tool bought, and only lots whose
  purchase price plus fees (plus `--min-profit`) is below the sell price. It
  never sells a lot at a loss and never sells your existing holdings.
- It stops buying a coin once unsold lots reach `--max-open-usd` (default $100).

```bash
# Replay the rule over the last ~3 days of candles (read-only)
python hl_wick_trader.py backtest --coins BTC xyz:NVDA

# Paper trading: live signals, no orders sent, no key needed
python hl_wick_trader.py run --coins xyz:NVDA xyz:TSLA

# Real orders (asks you to type "trade" once, then acts on its own)
python hl_wick_trader.py run --coins xyz:NVDA --execute
```

Stock markets use the `dex:COIN` form, for example `xyz:NVDA`.

### Caveats

- **Buys add leverage.** Each buy enlarges a leveraged position and moves its
  liquidation price closer. This pulls against keeping positions away from
  liquidation; keep `--max-open-usd` small relative to your margin.
- **"Never sell below cost" means lots can be held indefinitely.** If price
  keeps falling after a buy, the tool holds those lots and, once the cap is
  reached, stops buying. The backtest reports how many lots ended below cost.
- **The backtest is optimistic.** It counts an order as filled whenever the
  next candle trades through its price. Real orders are placed 10 seconds late
  and queue behind others, so fewer will fill. Three days is also a short
  sample.
- **Fees.** The default is your main-venue taker rate. Stock (HIP-3) markets
  charge more; pass `--fee-bps` to match.
- It only acts while it is running, and it uses the asset's current leverage
  setting.
- The live order path (`--execute`) has not been run against a funded account.
  Paper-trade first, then start with one coin and the minimum size.


## hl_margin_guard.py — move margin to a position that is close to liquidation

For **isolated-margin** positions (most stock markets are isolated-only). When
a position's mark price comes within `--trigger` (default 3 %) of its
liquidation price, it adds enough margin to push the liquidation price back to
`--restore-to` (default 6 %) away. When the position has recovered to
`--release-at` (default 10 %) away, it takes the borrowed margin back out and
returns it to where it came from.

Margin is taken from, in order:

1. The free balance on that venue. This weakens no other position.
2. Other isolated positions on the same venue, furthest from liquidation
   first, and never pulling a donor closer to its own liquidation than
   `--donor-floor` (default 15 %).

```bash
python hl_margin_guard.py --dex xyz                    # dry run: distances and proposed moves
python hl_margin_guard.py --dex xyz --execute          # asks "yes" before each round of moves
python hl_margin_guard.py --dex xyz --execute --watch  # type "guard" once, then it acts on its own
```

### Limits you should know

- **A donor can only give what it has above its initial margin.** Hyperliquid
  refuses to remove margin below the larger of the initial requirement and
  10 % of position value. In practice a donor can lend roughly its unrealised
  profit; a position near its entry price can lend almost nothing. If there is
  not enough, the tool says how many dollars short it is.
- **3 % is close.** In watch mode it checks every `--interval` seconds
  (default 10). A fast move can cover 3 % between checks, or while the tool is
  not running, and the position is liquidated before any margin arrives. A
  resting stop order on the exchange is the only protection that works when
  the tool is off.
- **Stocks fall together.** In a broad drop every position nears liquidation at
  once and there are no healthy donors.
- Each venue (main, `xyz`, …) has its own balance; margin is only moved within
  a venue. Cross-margin positions are listed but not touched, because they
  already share the account balance.
- The amount to add is an estimate from Hyperliquid's liquidation formula; the
  next check corrects any shortfall.
- Loans are recorded in `.hl_guard_state.json`. If you delete it, borrowed
  margin simply stays where it is.
- Not run against a funded account. The planning logic is unit-tested and the
  read-only path ran on live data, but only against an account with no
  isolated positions. Start with the dry run on your own account.

## ls_beta_dashboard.py — long/short fund beta

Estimates how exposed a basket of six public long/short equity funds is to the
market: the EWMA beta (half-life 12 trading days) of the basket's daily return
to the S&P 500 and to an equal-weight AI stock basket.

```bash
pip install yfinance pandas numpy matplotlib
python ls_beta_dashboard.py          # writes ls_beta.json and ls_beta_funds.json
python ls_beta_dashboard.py --plot   # also shows the chart
```

This is the realised beta of public funds, not reported hedge-fund
net leverage.


## naaim_exposure.py — NAAIM Exposure Index

Downloads the weekly NAAIM Exposure Index (a survey of active managers' US
equity exposure) from NAAIM's published spreadsheet and table, and writes
`naaim.json` for the dashboard. `dashboard/index.html` now reads this file; the
fund-beta script above is kept but no longer shown on the dashboard.

```bash
pip install pandas openpyxl requests
python naaim_exposure.py
```

## net_leverage_estimate.py — public-market estimate of net leverage

Fits the traced net-leverage series on the BOTZ and HYG prices (coefficients
from data before July 2024 only) and writes `net_leverage_estimate.json` for
the dashboard's grey estimate line. Needs `net_leverage_traced.json`.

```bash
python net_leverage_estimate.py
```

## soxl_compare.py — SOXL against net leverage

Downloads the SOXL price and measures how often it moved the same way as the
traced net-leverage line over 1, 4 and 13-week periods. Writes `soxl.json` and
`soxl_agreement.json` for the dashboard. Needs `net_leverage_traced.json`.

```bash
python soxl_compare.py
```

## hl_tech_leverage.py — leverage and forced selling in tech stock perps

Reads Hyperliquid's public data for nine tech stock perps (SOXL, NVDA, MU,
TSM, AMD, AVGO, SMH, the Nasdaq-100 market and TSLA). No key or wallet needed.

- **Cost of leverage:** the 7-day average funding rate as a yearly percent.
  High means leveraged longs are crowded.
- **Forced-selling day:** a market fell at least two of its usual daily moves
  on at least twice its usual volume.
- **Open positions:** Hyperliquid publishes no history, so each run appends the
  current reading to `hl_tech_oi_log.csv`. Run it daily to build the trend.

```bash
python hl_tech_leverage.py
```

The first run takes several minutes because the funding history is
rate-limited; it is cached in `hl_cache/`, so later runs are quick. Output goes
to `hl_tech_leverage.json` and `hl_tech_markets.json` for the dashboard.

## leverage_cost_research.py — futures financing and margin debt

Tests two longer-history leverage measures against later Nasdaq returns:

- **Futures financing spread:** the yearly rate implied by Nasdaq-100 and
  S&P 500 futures over the cash index, minus the 3-month Treasury bill yield.
- **Margin debt:** FINRA's monthly total of margin loans, as 12-month growth
  and relative to the level of the market.

```bash
pip install yfinance pandas numpy openpyxl requests
python leverage_cost_research.py
```

Prints the result tables and writes `leverage_cost_futures.json` and
`leverage_cost_margin.json`; the dashboard charts the margin-debt file.

## btc_token_vol_ratio.py — token volatility relative to Bitcoin

Tracks the 30-day volatility of ETH (and the median of an 11-token basket)
divided by Bitcoin's, from daily closes, and tests what the ratio predicted.
ETH and BTC come from Coinbase (history from mid-2016), the basket from Yahoo
Finance (from late 2017). Writes `btc_token_vol_ratio.json`.

```bash
python btc_token_vol_ratio.py
```

## ai_token_prices.py — daily AI model price record

Appends each day's price per million tokens for every model on OpenRouter's
public list to `ai_token_prices.csv`, with an open-weights flag. No account
needed. A daily scheduled task runs this and `hl_tech_leverage.py`.

```bash
python ai_token_prices.py
```

## leverage_regime_model.py — stretched, unwinding or washed out

Classifies each day since 1999 as calm, stretched, unwinding or washout from
FINRA margin debt (used one month late) and forced-selling breadth across 17
large tech stocks, using only information available on that date. Prints
Nasdaq returns after each regime for 1999-2012 and 2013 on, and writes
`leverage_regime.json`.

```bash
python leverage_regime_model.py
```
