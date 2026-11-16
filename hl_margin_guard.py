#!/usr/bin/env python3
"""Keep isolated-margin positions away from liquidation by moving margin.

When a position's mark price is within --trigger percent of its liquidation
price, add enough margin to push the liquidation price back to --restore-to
percent away. Margin comes from the account's free balance first, then from
isolated positions that are comfortably far from liquidation (never pulling a
donor closer than --donor-floor percent). When the rescued position is again
--release-at percent away, the borrowed margin is taken back out and returned
to the positions it came from.

Dry-run by default: nothing is signed or sent without --execute and a typed
confirmation. See README.md.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from dataclasses import dataclass
from decimal import ROUND_DOWN, ROUND_UP, Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

from hl_partial_tp import (
    ENV_ADDRESS,
    Position,
    fetch_ctx,
    is_address,
    load_agent_wallet,
    load_env_file,
    load_state,
    parse_positions,
    pct,
    save_state,
)

CENT = Decimal("0.01")
MIN_MOVE_USD = Decimal(1)  # ignore dust
SAFETY = Decimal("0.98")  # take slightly less than the computed maximum from a donor


# --------------------------------------------------------------------------
# Pure logic (unit tested)
# --------------------------------------------------------------------------


@dataclass
class Limits:
    trigger: Decimal
    restore_to: Decimal
    donor_floor: Decimal
    release_at: Decimal


@dataclass
class Move:
    coin: str
    usd: Decimal  # positive = add margin, negative = remove
    why: str


def liq_distance(p: Position) -> Optional[Decimal]:
    """How far the mark must move against the position to liquidate it (fraction of mark)."""
    if p.liquidation_px is None:
        return None
    return abs(p.mark_px - p.liquidation_px) / p.mark_px


def margin_per_distance(p: Position, max_leverage: Decimal) -> Decimal:
    """USD of isolated margin that moves the liquidation price by 100 % of mark.

    From Hyperliquid's formula liq = px - side * margin_available / size / (1 - l * side),
    with l = 1 / maintenance leverage and maintenance leverage = 2 * max leverage.
    """
    l = 1 / (2 * max_leverage)
    return p.mark_px * p.size * ((1 - l) if p.is_long else (1 + l))


def removable(p: Position, max_leverage: Decimal, keep_distance: Decimal) -> Decimal:
    """Margin that can leave p while (a) its liquidation distance stays >= keep_distance
    and (b) the exchange's rule holds: remaining margin >= max(initial margin, 10 % of value)."""
    d = liq_distance(p)
    if p.leverage_type != "isolated" or d is None or d <= keep_distance:
        return Decimal(0)
    by_distance = (d - keep_distance) * margin_per_distance(p, max_leverage)
    required = max(p.position_value / p.leverage, p.position_value / 10)
    by_exchange = p.margin_used - required
    amount = min(by_distance, by_exchange) * SAFETY
    return max(amount.quantize(CENT, rounding=ROUND_DOWN), Decimal(0))


def plan_rescues(positions: List[Position], max_lev: Dict[str, Decimal], free: Decimal, lim: Limits,
                 loans: Dict[str, List[Dict[str, str]]]):
    """Returns (moves, new_loans, notes). Moves are ordered: each removal precedes the add it funds."""
    moves: List[Move] = []
    notes: List[str] = []
    new_loans: Dict[str, List[Dict[str, str]]] = {}
    isolated = [p for p in positions if p.leverage_type == "isolated" and liq_distance(p) is not None]
    at_risk = sorted((p for p in isolated if liq_distance(p) <= lim.trigger), key=liq_distance)
    risk_coins = {p.coin for p in at_risk}
    # Donors: furthest from liquidation first; a position being rescued or holding a loan never donates.
    capacity = {
        p.coin: removable(p, max_lev[p.coin], lim.donor_floor)
        for p in sorted(isolated, key=liq_distance, reverse=True)
        if p.coin not in risk_coins and p.coin not in loans
    }
    for p in at_risk:
        d = liq_distance(p)
        need = ((lim.restore_to - d) * margin_per_distance(p, max_lev[p.coin])).quantize(CENT, rounding=ROUND_UP)
        got: List[Dict[str, str]] = []
        take = min(free, need).quantize(CENT, rounding=ROUND_DOWN)
        if take >= MIN_MOVE_USD:
            free -= take
            need -= take
            got.append({"from": "free", "usd": str(take)})
        for donor, cap in capacity.items():
            if need < MIN_MOVE_USD:
                break
            take = min(cap, need)
            if take < MIN_MOVE_USD:
                continue
            capacity[donor] -= take
            need -= take
            got.append({"from": donor, "usd": str(take)})
            moves.append(Move(donor, -take, f"lend to {p.coin}"))
        total = sum((Decimal(g["usd"]) for g in got), Decimal(0))
        head = f"{p.coin} is {d:.2%} from liquidation (trigger {lim.trigger:.2%})"
        if total >= MIN_MOVE_USD:
            moves.append(Move(p.coin, total, f"{d:.2%} from liquidation"))
            new_loans[p.coin] = got
            reach = d + total / margin_per_distance(p, max_lev[p.coin])
            notes.append(f"{head}: adding ${total:,.2f} moves it to about {reach:.2%}")
        if need >= MIN_MOVE_USD:
            notes.append(f"! {head}: SHORT ${need:,.2f} of the margin needed to reach {lim.restore_to:.2%} "
                         f"- no free balance or donor capacity left")
    return moves, new_loans, notes


def plan_releases(positions: List[Position], max_lev: Dict[str, Decimal], lim: Limits,
                  loans: Dict[str, List[Dict[str, str]]]):
    """Returns (moves, remaining_loans, notes) for rescued positions that have recovered."""
    moves: List[Move] = []
    notes: List[str] = []
    remaining: Dict[str, List[Dict[str, str]]] = {}
    by_coin = {p.coin: p for p in positions}
    for coin, entries in loans.items():
        p = by_coin.get(coin)
        if p is None or p.leverage_type != "isolated":
            notes.append(f"{coin}: position closed; its borrowed margin went back to free balance")
            continue
        d = liq_distance(p)
        if d is None or d < lim.release_at:
            remaining[coin] = entries
            continue
        budget = removable(p, max_lev[coin], lim.restore_to)
        left: List[Dict[str, str]] = []
        returned = Decimal(0)
        back: List[Move] = []
        for e in entries:
            amt = min(Decimal(e["usd"]), budget)
            if amt < MIN_MOVE_USD:
                left.append(e)
                continue
            budget -= amt
            returned += amt
            if e["from"] != "free":
                donor = by_coin.get(e["from"])
                if donor is not None and donor.leverage_type == "isolated":
                    back.append(Move(e["from"], amt, f"returned from {coin}"))
            if amt < Decimal(e["usd"]):
                left.append({"from": e["from"], "usd": str(Decimal(e["usd"]) - amt)})
        if returned >= MIN_MOVE_USD:
            moves.append(Move(coin, -returned, f"recovered to {d:.2%}; releasing borrowed margin"))
            moves.extend(back)
            notes.append(f"{coin} recovered to {d:.2%} from liquidation: returning ${returned:,.2f}")
        if left:
            remaining[coin] = left
    return moves, remaining, notes


# --------------------------------------------------------------------------
# One cycle
# --------------------------------------------------------------------------


def run_cycle(info, exchange, address: str, dexs: List[str], lim: Limits, state: Dict[str, Any], confirm) -> None:
    stamp = time.strftime("%H:%M:%S")
    for dex in dexs:
        ctx = fetch_ctx(info, dex)
        us = info.user_state(address, dex)
        positions = parse_positions(us, dex, ctx)
        free = Decimal(us.get("withdrawable", "0"))
        max_lev = {c: Decimal(str(v["maxLeverage"] or 1)) for c, v in ctx.items()}
        loans = state.setdefault(dex or "main", {})

        name = dex or "main"
        print(f"\n{stamp} [{name}] free balance ${free:,.2f}")
        for p in sorted(positions, key=lambda x: liq_distance(x) if liq_distance(x) is not None else Decimal(9)):
            d = liq_distance(p)
            lent = sum((Decimal(e["usd"]) for e in loans.get(p.coin, [])), Decimal(0))
            flag = "  <-- AT RISK" if d is not None and d <= lim.trigger and p.leverage_type == "isolated" else ""
            note = f"  (holding ${lent:,.2f} borrowed)" if lent else ""
            dist = f"{d:.2%}" if d is not None else "n/a"
            print(f"  {p.coin:<14}{'LONG' if p.is_long else 'SHORT':<6}{p.leverage_type:<9} margin ${p.margin_used:>10,.2f}  "
                  f"mark {p.mark_px.normalize():f}  liq {p.liquidation_px or '-'}  distance {dist}{flag}{note}")
        cross_risk = [p for p in positions if p.leverage_type == "cross" and liq_distance(p) is not None
                      and liq_distance(p) <= lim.trigger]
        for p in cross_risk:
            print(f"  ! {p.coin} is cross-margin and {liq_distance(p):.2%} from liquidation. Cross positions already "
                  f"share the whole account balance; this tool cannot add to them.")

        rel_moves, remaining, rel_notes = plan_releases(positions, max_lev, lim, loans)
        res_moves, new_loans, res_notes = plan_rescues(positions, max_lev, free, lim, remaining)
        moves = rel_moves + res_moves
        for n in rel_notes + res_notes:
            print(f"  {n}")
        if not moves:
            if exchange is not None:  # drop loans of closed positions
                loans.clear()
                loans.update(remaining)
            continue
        for m in moves:
            verb = "ADD" if m.usd > 0 else "REMOVE"
            print(f"  [{verb:<6}] ${abs(m.usd):>10,.2f} {'to' if m.usd > 0 else 'from'} {m.coin}  ({m.why})")
        if exchange is None:
            print("  DRY RUN - nothing was sent.")
            continue
        if not confirm(len(moves)):
            print("  Not confirmed - nothing was sent.")
            continue

        ok = True
        for m in moves:
            try:
                res = exchange.update_isolated_margin(float(m.usd), m.coin)
            except Exception as e:  # pylint: disable=broad-except
                res = {"status": "err", "response": str(e)}
            if res.get("status") != "ok":
                ok = False
                print(f"  x {m.coin}: margin change of ${m.usd:,.2f} failed: {res.get('response', res)}")
                print("    Stopping this round. Any margin already removed is in free balance; "
                      "the next round re-plans from the live account.")
                break
            print(f"  ✓ {m.coin}: {'+' if m.usd > 0 else '-'}${abs(m.usd):,.2f}")
        if ok:
            loans.clear()
            loans.update(remaining)
            for coin, entries in new_loans.items():
                loans.setdefault(coin, []).extend(entries)


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--address", help=f"account address; default ${ENV_ADDRESS}")
    ap.add_argument("--dex", action="append", default=[], metavar="NAME", help="HIP-3 dex to guard, e.g. xyz (repeatable)")
    ap.add_argument("--trigger", type=pct, default=Decimal("0.03"), metavar="PCT",
                    help="rescue when this close to liquidation, percent of mark (default 3)")
    ap.add_argument("--restore-to", type=pct, default=Decimal("0.06"), metavar="PCT",
                    help="add enough margin to be this far from liquidation (default 6)")
    ap.add_argument("--donor-floor", type=pct, default=Decimal("0.15"), metavar="PCT",
                    help="never pull a donor closer to liquidation than this (default 15)")
    ap.add_argument("--release-at", type=pct, default=Decimal("0.10"), metavar="PCT",
                    help="return borrowed margin once the rescued position is this far away (default 10)")
    ap.add_argument("--testnet", action="store_true")
    ap.add_argument("--execute", action="store_true", help="send margin changes (after a typed confirmation)")
    ap.add_argument("--watch", action="store_true", help="keep running")
    ap.add_argument("--interval", type=int, default=10, metavar="SEC", help="watch poll interval (default 10)")
    ap.add_argument("--state-file", default=".hl_guard_state.json")
    args = ap.parse_args(argv)
    if not Decimal(0) < args.trigger < args.restore_to < args.release_at:
        ap.error("need 0 < --trigger < --restore-to < --release-at")
    if args.donor_floor <= args.trigger:
        ap.error("--donor-floor must be above --trigger")
    if args.interval < 3:
        ap.error("--interval must be at least 3 seconds")
    return args


def main(argv=None) -> int:
    args = parse_args(argv)
    sys.stdout.reconfigure(line_buffering=True)
    load_env_file()
    address = (args.address or os.environ.get(ENV_ADDRESS, "")).strip()
    if not is_address(address):
        sys.exit(f"Provide the account address with --address or ${ENV_ADDRESS}.")

    from hyperliquid.info import Info
    from hyperliquid.utils import constants
    from hyperliquid.utils.error import ServerError

    base_url = constants.TESTNET_API_URL if args.testnet else constants.MAINNET_API_URL
    dexs = [""] + [d for d in args.dex if d]
    info = Info(base_url, skip_ws=True, perp_dexs=dexs)
    net = "TESTNET" if args.testnet else "MAINNET"
    lim = Limits(args.trigger, args.restore_to, args.donor_floor, args.release_at)
    print(f"Hyperliquid {net} | account {address} | rescue at {lim.trigger:.1%}, restore to {lim.restore_to:.1%}, "
          f"donor floor {lim.donor_floor:.1%}, release at {lim.release_at:.1%}")

    exchange = None
    if args.execute:
        if not sys.stdin.isatty():
            sys.exit("--execute needs an interactive terminal for the confirmation prompt.")
        from hyperliquid.exchange import Exchange

        wallet = load_agent_wallet()
        print(f"Signing with API wallet {wallet.address}")
        exchange = Exchange(wallet, base_url, account_address=address, perp_dexs=dexs)

    state_path = Path(args.state_file)
    all_state = load_state(state_path)
    state = all_state.setdefault(f"{net}:{address.lower()}", {})
    armed = {"ok": False}

    def confirm(n: int) -> bool:
        if armed["ok"]:
            return True
        return input(f"  Type 'yes' to send these {n} margin change(s): ").strip().lower() == "yes"

    if exchange is not None and args.watch:
        print("\nWATCH MODE: margin will be moved between your positions automatically, without asking each time, "
              "whenever a position comes within the trigger distance. Lending margin moves the donor's own "
              "liquidation price closer.")
        if input("Type 'guard' to start: ").strip().lower() != "guard":
            sys.exit("Not confirmed - nothing was sent.")
        armed["ok"] = True

    try:
        while True:
            try:
                run_cycle(info, exchange, address, dexs, lim, state, confirm)
            except (OSError, ServerError) as e:
                if not args.watch:
                    raise
                print(f"! network error, will retry: {e}", file=sys.stderr)
            if exchange is not None:
                save_state(state_path, all_state)
            if not args.watch:
                break
            time.sleep(args.interval)
    except KeyboardInterrupt:
        if exchange is not None:
            save_state(state_path, all_state)
        print("\nStopped. Margin already moved stays where it is; loans are recorded in the state file.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
