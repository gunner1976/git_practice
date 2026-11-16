#!/usr/bin/env python3
"""Buy sharp 1-minute drops and sell sharp 1-minute spikes on Hyperliquid perps.

A candle is a signal when its open-to-close move is at least --multiple times
the average absolute move of the preceding --lookback candles (and at least
--min-move percent). --delay seconds into the next minute the tool places a
limit order at the signal candle's close:

  down candle -> buy  --buy-usd worth
  up candle   -> sell lots this tool bought earlier, but only lots whose
                 purchase price (plus fees and --min-profit) is below the sell
                 price. It never sells a lot at a loss and never touches the
                 rest of your position.

Modes:
  backtest   replay the rule over recent 1m candles (read-only)
  run        live loop; PAPER trading unless --execute is given and confirmed

See README.md for caveats.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

from hl_partial_tp import (
    ENV_ADDRESS,
    MIN_ORDER_NOTIONAL,
    fetch_ctx,
    fetch_taker_fee,
    is_address,
    load_agent_wallet,
    load_env_file,
    load_state,
    pct,
    round_price,
    round_size_down,
    save_state,
)

MINUTE_MS = 60_000
MAX_CANDLES = 5000  # what the API serves per request


# --------------------------------------------------------------------------
# Pure logic (unit tested)
# --------------------------------------------------------------------------


@dataclass
class Candle:
    t: int  # open time, ms
    o: Decimal
    h: Decimal
    l: Decimal
    c: Decimal
    v: Decimal = Decimal(0)  # volume in base units

    @property
    def body(self) -> Decimal:
        return (self.c - self.o) / self.o


@dataclass
class Rule:
    lookback: int
    multiple: Decimal
    min_move: Decimal  # fraction
    vol_multiple: Decimal = Decimal(0)  # 0 disables the volume condition


def parse_candles(raw: List[Dict[str, Any]]) -> List[Candle]:
    return [Candle(int(r["t"]), Decimal(r["o"]), Decimal(r["h"]), Decimal(r["l"]), Decimal(r["c"]),
                   Decimal(r.get("v", "0"))) for r in raw]


def detect(candles: List[Candle], i: int, rule: Rule) -> int:
    """-1 for a disproportionate down candle at index i, +1 for up, else 0."""
    if i < rule.lookback:
        return 0
    prev = candles[i - rule.lookback : i]
    baseline = sum(abs(p.body) for p in prev) / len(prev)
    threshold = max(rule.multiple * baseline, rule.min_move)
    body = candles[i].body
    if rule.vol_multiple > 0:
        avg_vol = sum(p.v for p in prev) / len(prev)
        if candles[i].v < rule.vol_multiple * avg_vol:
            return 0  # big move on ordinary volume: not a signal
    if body <= -threshold:
        return -1
    if body >= threshold:
        return 1
    return 0


def sellable(lots: List[Dict[str, str]], sell_px: Decimal, fee: Decimal, min_profit: Decimal) -> List[int]:
    """Indexes of lots that are profitable at sell_px after fees on both legs."""
    return [
        i
        for i, lot in enumerate(lots)
        if sell_px * (1 - fee) > Decimal(lot["px"]) * (1 + fee) * (1 + min_profit)
    ]


def inventory_usd(lots: List[Dict[str, str]]) -> Decimal:
    return sum((Decimal(l["px"]) * Decimal(l["sz"]) for l in lots), Decimal(0))


def backtest(candles: List[Candle], rule: Rule, sz_decimals: int, buy_usd: Decimal, max_open_usd: Decimal,
             fee: Decimal, min_profit: Decimal) -> Dict[str, Any]:
    """Replay the rule. An order at the signal close is assumed filled if the
    next candle trades through that price (optimistic: ignores the first
    seconds of that candle and queue position)."""
    lots: List[Dict[str, str]] = []
    r = dict(down=0, up=0, buys=0, buys_missed=0, buys_capped=0, sells=0, sells_missed=0, sells_blocked=0,
             realized=Decimal(0), fees=Decimal(0), max_inventory=Decimal(0), worst_unrealized=Decimal(0))
    for i in range(rule.lookback, len(candles) - 1):
        sig = detect(candles, i, rule)
        nxt = candles[i + 1]
        level = round_price(candles[i].c, sz_decimals)
        if sig == -1:
            r["down"] += 1
            sz = round_size_down(buy_usd / level, sz_decimals)
            if inventory_usd(lots) + sz * level > max_open_usd:
                r["buys_capped"] += 1
            elif nxt.l <= level:
                lots.append({"px": str(level), "sz": str(sz), "t": str(nxt.t)})
                r["buys"] += 1
                r["fees"] += sz * level * fee
            else:
                r["buys_missed"] += 1
        elif sig == 1:
            r["up"] += 1
            idx = sellable(lots, level, fee, min_profit)
            if lots and not idx:
                r["sells_blocked"] += 1
            elif idx and nxt.h >= level:
                for j in sorted(idx, reverse=True):
                    lot = lots.pop(j)
                    sz = Decimal(lot["sz"])
                    r["realized"] += sz * (level - Decimal(lot["px"]))
                    r["fees"] += sz * level * fee
                    r["sells"] += 1
            elif idx:
                r["sells_missed"] += 1
        r["max_inventory"] = max(r["max_inventory"], inventory_usd(lots))
        unreal = sum((Decimal(l["sz"]) * (nxt.l - Decimal(l["px"])) for l in lots), Decimal(0))
        r["worst_unrealized"] = min(r["worst_unrealized"], unreal)
    last = candles[-1].c
    r["open_lots"] = len(lots)
    r["open_usd"] = inventory_usd(lots)
    r["unrealized"] = sum((Decimal(l["sz"]) * (last - Decimal(l["px"])) for l in lots), Decimal(0))
    r["underwater_lots"] = sum(1 for l in lots if Decimal(l["px"]) > last)
    return r


# --------------------------------------------------------------------------
# Hyperliquid access
# --------------------------------------------------------------------------


def fetch_candles(info, coin: str, count: int) -> List[Candle]:
    """The most recent `count` *closed* 1m candles (the in-progress one is dropped)."""
    now = int(time.time() * 1000)
    raw = info.candles_snapshot(coin, "1m", now - (count + 2) * MINUTE_MS, now)
    return [c for c in parse_candles(raw) if c.t + MINUTE_MS <= now][-count:]


def bid_share(book: Dict[str, Any], depth: Decimal) -> Optional[Decimal]:
    """Bids as a fraction of resting notional within `depth` of mid (0.5 = balanced)."""
    bids, asks = book["levels"]
    if not bids or not asks:
        return None
    mid = (Decimal(bids[0]["px"]) + Decimal(asks[0]["px"])) / 2
    b = sum((Decimal(x["px"]) * Decimal(x["sz"]) for x in bids if Decimal(x["px"]) >= mid * (1 - depth)), Decimal(0))
    a = sum((Decimal(x["px"]) * Decimal(x["sz"]) for x in asks if Decimal(x["px"]) <= mid * (1 + depth)), Decimal(0))
    return b / (a + b) if a + b > 0 else None


def fills_for_oid(info, address: str, oid: int, since_ms: int):
    """(filled size, average price) of an order, from the account's fills."""
    fills = [f for f in info.user_fills_by_time(address, since_ms) if f.get("oid") == oid]
    sz = sum((Decimal(f["sz"]) for f in fills), Decimal(0))
    if sz == 0:
        return Decimal(0), None
    return sz, sum((Decimal(f["sz"]) * Decimal(f["px"]) for f in fills), Decimal(0)) / sz


def send_limit(exchange, coin: str, is_buy: bool, sz: Decimal, px: Decimal) -> Optional[Dict[str, Any]]:
    """Place a GTC limit order. Returns {'oid', 'filled'} or None if rejected."""
    try:
        res = exchange.order(coin, is_buy, float(sz), float(px), {"limit": {"tif": "Gtc"}}, reduce_only=not is_buy)
    except Exception as e:  # pylint: disable=broad-except
        print(f"    x {coin}: request failed: {e}")
        return None
    if res.get("status") != "ok":
        print(f"    x {coin}: rejected: {res.get('response', res)}")
        return None
    st = res["response"]["data"]["statuses"][0]
    if not isinstance(st, dict) or "error" in st:
        print(f"    x {coin}: rejected: {st.get('error') if isinstance(st, dict) else st}")
        return None
    body = st.get("resting") or st.get("filled") or {}
    return {"oid": body.get("oid"), "filled": "filled" in st}


# --------------------------------------------------------------------------
# Modes
# --------------------------------------------------------------------------


def cmd_backtest(info, args, rule: Rule, fee: Decimal) -> None:
    print(f"Rule: 1m body >= {rule.multiple}x and volume >= {rule.vol_multiple}x the mean of the prior "
          f"{rule.lookback} candles, body >= {rule.min_move:.2%}; ${args.buy_usd} per buy, cap ${args.max_open_usd}, fee {fee * 10000:.2f} bps/side\n")
    for coin in args.coins:
        ctx = fetch_ctx(info, coin.split(":")[0] if ":" in coin else "")
        if coin not in ctx:
            print(f"{coin}: unknown market (HIP-3 markets need --dex NAME and the NAME:COIN form)")
            continue
        candles = fetch_candles(info, coin, min(args.hours * 60, MAX_CANDLES))
        if len(candles) <= rule.lookback + 1:
            print(f"{coin}: not enough candles")
            continue
        r = backtest(candles, rule, ctx[coin]["szDecimals"], args.buy_usd, args.max_open_usd, fee, args.min_profit)
        hours = len(candles) / 60
        move = (candles[-1].c / candles[0].o - 1) * 100
        print(f"{coin}: {hours:.1f} h of candles, price {move:+.2f}% over the window")
        print(f"  signals      {r['down']} down, {r['up']} up")
        print(f"  buys         {r['buys']} filled, {r['buys_missed']} not reached, {r['buys_capped']} blocked by the cap")
        print(f"  sells        {r['sells']} lots sold, {r['sells_missed']} not reached, "
              f"{r['sells_blocked']} up-signals with every lot still below cost")
        print(f"  realized     ${r['realized']:,.2f} before fees, fees ${r['fees']:,.2f}, "
              f"net ${r['realized'] - r['fees']:,.2f}")
        print(f"  still held   {r['open_lots']} lots (${r['open_usd']:,.2f}), unrealized ${r['unrealized']:,.2f}, "
              f"{r['underwater_lots']} below cost")
        print(f"  worst point  inventory peaked at ${r['max_inventory']:,.2f}; "
              f"largest unrealized loss ${r['worst_unrealized']:,.2f}\n")
    print("Fills are assumed whenever the next candle trades through the order price. Real fills will be fewer.")


def sleep_until_next_tick(delay: int) -> None:
    now = time.time()
    target = (int(now) // 60 + 1) * 60 + delay
    time.sleep(max(target - now, 0))


def cmd_run(info, exchange, address: str, args, rule: Rule, fee: Decimal, all_state, state, state_path) -> None:
    live = exchange is not None
    tag = "LIVE" if live else "PAPER"
    print(f"[{tag}] watching {', '.join(args.coins)}; acting {args.delay}s after each minute closes. Ctrl-C to stop.")
    while True:
        sleep_until_next_tick(args.delay)
        stamp = time.strftime("%H:%M:%S")
        pending = []  # orders placed this minute
        for coin in args.coins:
            try:
                ctx = fetch_ctx(info, coin.split(":")[0] if ":" in coin else "")[coin]
                candles = fetch_candles(info, coin, rule.lookback + 1)
            except Exception as e:  # pylint: disable=broad-except
                print(f"{stamp} {coin}: data error, skipping this minute: {e}")
                continue
            now = int(time.time() * 1000)
            if len(candles) < rule.lookback + 1 or now - (candles[-1].t + MINUTE_MS) > MINUTE_MS:
                continue  # no fresh closed candle (quiet market or late data)
            sig = detect(candles, len(candles) - 1, rule)
            if sig == 0:
                continue
            szd = int(ctx["szDecimals"])
            level = round_price(candles[-1].c, szd)
            st = state.setdefault(coin, {"lots": [], "realized": "0"})
            lots = st["lots"]
            body = candles[-1].body
            try:
                share = bid_share(info.l2_snapshot(coin), args.book_depth)
            except Exception:  # pylint: disable=broad-except
                share = None
            book = f", book {share:.0%} bids" if share is not None else ""
            if sig == -1 and args.min_bid_share is not None and share is not None and share < args.min_bid_share:
                print(f"{stamp} {coin}: DOWN {body:+.2%}{book}; not buying, below --min-bid-share")
                continue
            if sig == -1:
                sz = round_size_down(args.buy_usd / level, szd)
                if sz * level < MIN_ORDER_NOTIONAL:
                    print(f"{stamp} {coin}: DOWN {body:+.2%} but --buy-usd is below the $10 minimum order")
                    continue
                if inventory_usd(lots) + sz * level > args.max_open_usd:
                    print(f"{stamp} {coin}: DOWN {body:+.2%}; not buying, already holding "
                          f"${inventory_usd(lots):,.2f} (cap ${args.max_open_usd})")
                    continue
                print(f"{stamp} {coin}: DOWN {body:+.2%}{book} -> [{tag}] BUY {sz} @ {level}")
                pending.append(dict(coin=coin, is_buy=True, sz=sz, px=level, idx=[]))
            else:
                idx = sellable(lots, level, fee, args.min_profit)
                if not idx:
                    if lots:
                        print(f"{stamp} {coin}: UP {body:+.2%}; not selling, all {len(lots)} lots are below cost at {level}")
                    continue
                sz = sum((Decimal(lots[i]["sz"]) for i in idx), Decimal(0))
                print(f"{stamp} {coin}: UP {body:+.2%}{book} -> [{tag}] SELL {sz} @ {level} ({len(idx)} lots)")
                pending.append(dict(coin=coin, is_buy=False, sz=sz, px=level, idx=idx))

        if not pending:
            continue
        placed_at = int(time.time() * 1000)
        for o in pending:
            o["order"] = send_limit(exchange, o["coin"], o["is_buy"], o["sz"], o["px"]) if live else {"oid": None}
        time.sleep(args.order_ttl)

        for o in pending:
            coin, st = o["coin"], state[o["coin"]]
            if live:
                if not o["order"] or o["order"]["oid"] is None:
                    continue
                oid = o["order"]["oid"]
                if not o["order"]["filled"]:
                    try:
                        exchange.cancel(coin, oid)  # harmless if it already filled
                    except Exception as e:  # pylint: disable=broad-except
                        print(f"    ! {coin}: cancel of oid {oid} failed, CHECK IT MANUALLY: {e}")
                filled, avg = fills_for_oid(info, address, oid, placed_at - 5000)
            else:  # paper: filled if the current minute traded through the price
                cur = parse_candles(info.candles_snapshot(coin, "1m", placed_at - MINUTE_MS, int(time.time() * 1000)))[-1]
                hit = cur.l <= o["px"] if o["is_buy"] else cur.h >= o["px"]
                filled, avg = (o["sz"], o["px"]) if hit else (Decimal(0), None)
            if filled == 0:
                print(f"    {coin}: {'buy' if o['is_buy'] else 'sell'} @ {o['px']} did not fill; cancelled")
                continue
            if o["is_buy"]:
                st["lots"].append({"px": str(avg), "sz": str(filled), "t": str(placed_at)})
                print(f"    {coin}: bought {filled} @ {avg}")
            else:
                remaining, pnl = filled, Decimal(0)
                for i in sorted(o["idx"], reverse=True):  # consume sold lots
                    lot = st["lots"][i]
                    take = min(Decimal(lot["sz"]), remaining)
                    pnl += take * (avg - Decimal(lot["px"]))
                    remaining -= take
                    if take == Decimal(lot["sz"]):
                        st["lots"].pop(i)
                    else:
                        lot["sz"] = str(Decimal(lot["sz"]) - take)
                    if remaining <= 0:
                        break
                st["realized"] = str(Decimal(st["realized"]) + pnl)
                print(f"    {coin}: sold {filled} @ {avg}, profit ${pnl:,.2f} before fees "
                      f"(total ${Decimal(st['realized']):,.2f})")
        save_state(state_path, all_state)


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("mode", choices=["backtest", "run"])
    ap.add_argument("--coins", nargs="+", required=True, metavar="COIN", help="markets, e.g. BTC or xyz:NVDA")
    ap.add_argument("--dex", action="append", default=[], metavar="NAME", help="HIP-3 dex to load (repeatable)")
    ap.add_argument("--lookback", type=int, default=10, help="candles in the baseline (default 10)")
    ap.add_argument("--multiple", type=Decimal, default=Decimal(3), help="signal = this many times the baseline (default 3)")
    ap.add_argument("--min-move", type=pct, default=Decimal("0.003"), metavar="PCT",
                    help="smallest candle move that can be a signal, percent (default 0.3)")
    ap.add_argument("--vol-multiple", type=Decimal, default=Decimal(3),
                    help="candle volume must be this many times the baseline volume (default 3; 0 = ignore volume)")
    ap.add_argument("--book-depth", type=pct, default=Decimal("0.005"), metavar="PCT",
                    help="order-book band around mid used for the bid share, percent (default 0.5)")
    ap.add_argument("--min-bid-share", type=pct, metavar="PCT",
                    help="skip a buy when bids are less than this percent of resting size near mid (default: off)")
    ap.add_argument("--buy-usd", type=Decimal, default=Decimal(25), help="notional per buy (default 25)")
    ap.add_argument("--max-open-usd", type=Decimal, default=Decimal(100),
                    help="stop buying a coin once unsold lots reach this cost (default 100)")
    ap.add_argument("--min-profit", type=pct, default=Decimal(0), metavar="PCT",
                    help="extra profit required before a lot may be sold, percent (default 0)")
    ap.add_argument("--fee-bps", type=Decimal, help="fee per side (default: your taker rate from the API)")
    ap.add_argument("--delay", type=int, default=10, help="seconds into the next minute to act (default 10)")
    ap.add_argument("--order-ttl", type=int, default=40, help="cancel unfilled orders after this many seconds (default 40)")
    ap.add_argument("--hours", type=int, default=72, help="backtest window (default 72; the API serves ~83 h of 1m candles)")
    ap.add_argument("--address", help=f"account address; default ${ENV_ADDRESS}")
    ap.add_argument("--testnet", action="store_true")
    ap.add_argument("--execute", action="store_true", help="run mode: send real orders (after a typed confirmation)")
    ap.add_argument("--state-file", default=".hl_wick_state.json")
    args = ap.parse_args(argv)
    if args.lookback < 2 or args.multiple <= 0 or args.buy_usd <= 0:
        ap.error("--lookback must be >= 2 and --multiple, --buy-usd positive")
    if not 0 <= args.delay <= 30 or not 5 <= args.order_ttl or args.delay + args.order_ttl > 55:
        ap.error("--delay must be 0-30 and --delay + --order-ttl at most 55 seconds")
    return args


def main(argv=None) -> int:
    args = parse_args(argv)
    sys.stdout.reconfigure(line_buffering=True)  # keep logs flowing when output is piped to a file
    load_env_file()
    from hyperliquid.info import Info
    from hyperliquid.utils import constants

    base_url = constants.TESTNET_API_URL if args.testnet else constants.MAINNET_API_URL
    dexs = [""] + sorted({d for d in args.dex if d} | {c.split(":")[0] for c in args.coins if ":" in c})
    info = Info(base_url, skip_ws=True, perp_dexs=dexs)
    rule = Rule(args.lookback, args.multiple, args.min_move, args.vol_multiple)

    address = (args.address or os.environ.get(ENV_ADDRESS, "")).strip()
    if args.fee_bps is not None:
        fee = args.fee_bps / 10000
    elif is_address(address):
        fee = fetch_taker_fee(info, address)
    else:
        fee = Decimal("0.00045")  # base taker tier

    if args.mode == "backtest":
        cmd_backtest(info, args, rule, fee)
        return 0

    unknown = [c for c in args.coins if c not in info.name_to_coin]
    if unknown:
        sys.exit(f"Unknown market(s): {', '.join(unknown)}")
    exchange = None
    net = "TESTNET" if args.testnet else "MAINNET"
    if args.execute:
        if not is_address(address):
            sys.exit(f"Provide the account address with --address or ${ENV_ADDRESS}.")
        if not sys.stdin.isatty():
            sys.exit("--execute needs an interactive terminal for the confirmation prompt.")
        from hyperliquid.exchange import Exchange

        wallet = load_agent_wallet()
        print(f"Signing with API wallet {wallet.address} for account {address} on {net}")
        print(f"This will BUY up to ${args.max_open_usd} per coin (${args.buy_usd} at a time) on "
              f"{', '.join(args.coins)} with real funds, automatically, until you stop it.\n"
              f"Buys add to your leveraged position and move its liquidation price closer.")
        if input("Type 'trade' to start: ").strip().lower() != "trade":
            sys.exit("Not confirmed - nothing was sent.")
        exchange = Exchange(wallet, base_url, account_address=address, perp_dexs=dexs)

    state_path = Path(args.state_file)
    all_state = load_state(state_path)
    state = all_state.setdefault(f"{net}:{address.lower() if exchange else 'paper'}", {})
    try:
        cmd_run(info, exchange, address, args, rule, fee, all_state, state, state_path)
    except KeyboardInterrupt:
        save_state(state_path, all_state)
        print("\nStopped. Lots bought so far stay in your position and in the state file.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
