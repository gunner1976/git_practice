#!/usr/bin/env python3
"""Partial take-profit manager for Hyperliquid perp positions.

Reads open positions, computes the price at which return-on-margin reaches a
threshold, and (only with --execute plus a typed confirmation) places
reduce-only take-profit trigger orders for a fraction of each position.

Dry-run is the default: without --execute no private key is loaded and nothing
is signed or sent.

See README.md for setup, fill semantics and caveats.
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
import time
from dataclasses import dataclass, field
from decimal import ROUND_CEILING, ROUND_DOWN, ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional

# Hyperliquid rejects orders below $10 notional ("Order must have minimum value of $10.").
MIN_ORDER_NOTIONAL = Decimal("10")
# Slippage tolerance Hyperliquid documents for TP/SL *market* orders.
MARKET_TPSL_SLIPPAGE = Decimal("0.10")
# Perp prices: at most 5 significant figures and (6 - szDecimals) decimals.
PERP_MAX_DECIMALS = 6
PRICE_SIG_FIGS = 5
# Client order ids created by this tool start with these bytes ("tp" + tag) so
# they are recognisable in the open-orders list.
CLOID_PREFIX = "0x7470a11c"
# Two trigger prices closer than this (relative) are treated as the same level.
DEDUPE_TOLERANCE = Decimal("0.0005")
MAX_LEVEL = 10_000
MAX_CONSECUTIVE_FAILURES = 3

ENV_KEY = "HL_AGENT_PRIVATE_KEY"
ENV_ADDRESS = "HL_ACCOUNT_ADDRESS"


# --------------------------------------------------------------------------
# Pure maths (unit tested, no network)
# --------------------------------------------------------------------------


def round_size_down(sz: Decimal, sz_decimals: int) -> Decimal:
    """Floor a size to the asset's lot size (szDecimals)."""
    return sz.quantize(Decimal(1).scaleb(-sz_decimals), rounding=ROUND_DOWN)


def round_size_up(sz: Decimal, sz_decimals: int) -> Decimal:
    return sz.quantize(Decimal(1).scaleb(-sz_decimals), rounding=ROUND_CEILING)


def round_price(px: Decimal, sz_decimals: int) -> Decimal:
    """Round a perp price to Hyperliquid's tick rules.

    Up to 5 significant figures and no more than (6 - szDecimals) decimal
    places; integer prices are always allowed.
    """
    if px <= 0:
        raise ValueError(f"price must be positive, got {px}")
    max_decimals = max(PERP_MAX_DECIMALS - sz_decimals, 0)
    # Decimal places allowed by the 5-significant-figure rule.
    sig_decimals = PRICE_SIG_FIGS - (px.adjusted() + 1)
    decimals = max(min(sig_decimals, max_decimals), 0)
    rounded = px.quantize(Decimal(1).scaleb(-decimals), rounding=ROUND_HALF_UP)
    # Rounding can add a digit (99999.6 -> 100000); integers are always valid.
    return rounded


def target_price(
    entry: Decimal,
    leverage: Decimal,
    is_long: bool,
    threshold: Decimal,
    level: int = 1,
    exit_fee: Decimal = Decimal(0),
    entry_fee: Decimal = Decimal(0),
) -> Decimal:
    """Price at which return on margin equals level * threshold, net of fees.

    Margin is entry notional / leverage, so without fees this is
        long:  entry * (1 + level*threshold/leverage)
        short: entry * (1 - level*threshold/leverage)
    Fees are rates on notional (0.00045 = 4.5 bps). With them the price P solves
        long:  (P - E) - exit_fee*P - entry_fee*E = level*threshold*E/leverage
        short: (E - P) - exit_fee*P - entry_fee*E = level*threshold*E/leverage
    May return a non-positive number for shorts (unreachable target).
    """
    move = Decimal(level) * threshold / leverage + entry_fee
    if is_long:
        return entry * (1 + move) / (1 - exit_fee)
    return entry * (1 - move) / (1 + exit_fee)


def new_cloid() -> str:
    return CLOID_PREFIX + secrets.token_hex(12)


# --------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------


@dataclass
class Position:
    coin: str
    dex: str
    is_long: bool
    size: Decimal  # absolute
    entry_px: Decimal
    leverage: Decimal
    leverage_type: str
    margin_used: Decimal
    position_value: Decimal
    unrealized_pnl: Decimal
    roe: Decimal  # fraction, e.g. 0.25 = +25 %
    liquidation_px: Optional[Decimal]
    sz_decimals: int
    mark_px: Decimal

    @property
    def identity(self) -> str:
        """Changes whenever the levels would change (new entry, flip, leverage)."""
        return f"{'L' if self.is_long else 'S'}|{self.entry_px}|{self.leverage}"


@dataclass
class Plan:
    position: Position
    level: int = 0
    trigger_px: Optional[Decimal] = None
    limit_px: Optional[Decimal] = None
    size: Optional[Decimal] = None
    notional: Optional[Decimal] = None
    is_market: bool = True
    action: str = "skip"  # "place" | "skip"
    notes: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


@dataclass
class Config:
    threshold: Decimal
    fraction: Decimal
    fee_mode: str
    taker_fee: Decimal
    limit_slippage: Optional[Decimal]
    bump_to_min: bool


def parse_positions(user_state: Dict[str, Any], dex: str, ctx_by_coin: Dict[str, Dict[str, Any]]) -> List[Position]:
    out = []
    for ap in user_state.get("assetPositions", []):
        p = ap["position"]
        szi = Decimal(p["szi"])
        if szi == 0:
            continue
        ctx = ctx_by_coin.get(p["coin"])
        if ctx is None or ctx.get("markPx") is None:
            print(f"  ! {p['coin']}: no market metadata/mark price, skipping", file=sys.stderr)
            continue
        liq = p.get("liquidationPx")
        out.append(
            Position(
                coin=p["coin"],
                dex=dex,
                is_long=szi > 0,
                size=abs(szi),
                entry_px=Decimal(p["entryPx"]),
                leverage=Decimal(str(p["leverage"]["value"])),
                leverage_type=p["leverage"]["type"],
                margin_used=Decimal(p["marginUsed"]),
                position_value=Decimal(p["positionValue"]),
                unrealized_pnl=Decimal(p["unrealizedPnl"]),
                roe=Decimal(p["returnOnEquity"]),
                liquidation_px=Decimal(liq) if liq else None,
                sz_decimals=int(ctx["szDecimals"]),
                mark_px=Decimal(ctx["markPx"]),
            )
        )
    return out


def existing_tp_orders(open_orders: List[Dict[str, Any]], pos: Position) -> List[Dict[str, Any]]:
    """Open reduce-only take-profit trigger orders on the closing side of pos."""
    closing_side = "A" if pos.is_long else "B"  # A = ask/sell, B = bid/buy
    return [
        o
        for o in open_orders
        if o.get("coin") == pos.coin
        and o.get("isTrigger")
        and o.get("reduceOnly")
        and o.get("side") == closing_side
        and "take profit" in str(o.get("orderType", "")).lower()
    ]


def build_plan(pos: Position, cfg: Config, start_level: int, open_orders: List[Dict[str, Any]]) -> Plan:
    plan = Plan(position=pos, is_market=cfg.limit_slippage is None)
    exit_fee = cfg.taker_fee if cfg.fee_mode in ("exit", "roundtrip") else Decimal(0)
    entry_fee = cfg.taker_fee if cfg.fee_mode == "roundtrip" else Decimal(0)

    # Find the first level (>= start_level) whose trigger is still ahead of the mark.
    level = max(start_level, 1)
    trigger = None
    while level <= MAX_LEVEL:
        raw = target_price(pos.entry_px, pos.leverage, pos.is_long, cfg.threshold, level, exit_fee, entry_fee)
        if raw <= 0:
            plan.notes.append(
                f"level {level} needs a price <= 0 (short at {pos.leverage}x cannot reach "
                f"+{cfg.threshold * level:.0%} on margin)"
            )
            return plan
        px = round_price(raw, pos.sz_decimals)
        if px <= 0:
            plan.notes.append(f"level {level} target rounds to zero at this asset's tick size")
            return plan
        ahead = px > pos.mark_px if pos.is_long else px < pos.mark_px
        if ahead:
            trigger = px
            break
        level += 1
    if trigger is None:
        plan.notes.append("no reachable level found")
        return plan
    if level > max(start_level, 1):
        plan.notes.append(f"mark is already past level {level - 1}; using level {level}")
    plan.level = level
    plan.trigger_px = trigger

    # Limit price sent with the trigger order.
    slip = MARKET_TPSL_SLIPPAGE if plan.is_market else cfg.limit_slippage
    raw_limit = trigger * (1 - slip) if pos.is_long else trigger * (1 + slip)
    plan.limit_px = round_price(raw_limit, pos.sz_decimals)

    # Size.
    raw_size = pos.size * cfg.fraction
    size = round_size_down(raw_size, pos.sz_decimals)
    lot = Decimal(1).scaleb(-pos.sz_decimals)
    ref_px = min(trigger, pos.mark_px)  # conservative price for the $10 check
    min_size = min(round_size_up(MIN_ORDER_NOTIONAL * Decimal("1.01") / ref_px, pos.sz_decimals), pos.size)

    if size <= 0 or size * ref_px < MIN_ORDER_NOTIONAL:
        shown = f"{size} {pos.coin} (${size * ref_px:.2f})" if size > 0 else f"less than one lot ({lot} {pos.coin})"
        msg = (
            f"{cfg.fraction:.4%} of position = {shown}, below the "
            f"${MIN_ORDER_NOTIONAL} minimum order value (min ≈ {min_size} {pos.coin}, "
            f"{min_size / pos.size:.2%} of position)"
        )
        if cfg.bump_to_min:
            plan.warnings.append(msg + f" -> bumped to {min_size} (--bump-to-min)")
            size = min_size
        else:
            plan.warnings.append(msg + " -> skipped (use --bump-to-min or a larger --fraction)")
            plan.size = size
            plan.notional = size * trigger
            return plan
    plan.size = size
    plan.notional = size * trigger

    # Do not stack a duplicate on top of an order that is already resting there.
    for o in existing_tp_orders(open_orders, pos):
        try:
            opx = Decimal(str(o["triggerPx"]))
        except Exception:  # pylint: disable=broad-except
            continue
        if abs(opx - trigger) / trigger <= DEDUPE_TOLERANCE:
            plan.notes.append(f"TP already resting at {opx} for {o.get('sz')} (oid {o.get('oid')})")
            return plan

    plan.action = "place"
    return plan


# --------------------------------------------------------------------------
# State (only used so re-arming does not re-fire a level after a retrace)
# --------------------------------------------------------------------------


def load_state(path: Path) -> Dict[str, Any]:
    if path.exists():
        return json.loads(path.read_text())
    return {}


def save_state(path: Path, state: Dict[str, Any]) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(state, indent=2, sort_keys=True))
    tmp.replace(path)


# --------------------------------------------------------------------------
# Hyperliquid access
# --------------------------------------------------------------------------


def load_env_file() -> None:
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    # .env next to the script, then the working directory. Real env vars win.
    load_dotenv(Path(__file__).resolve().parent / ".env")
    load_dotenv(Path.cwd() / ".env")


def is_address(s: str) -> bool:
    return len(s) == 42 and s.startswith("0x") and all(c in "0123456789abcdefABCDEF" for c in s[2:])


def fetch_ctx(info, dex: str) -> Dict[str, Dict[str, Any]]:
    """coin -> {szDecimals, markPx} for one perp dex."""
    meta, ctxs = info.post("/info", {"type": "metaAndAssetCtxs", "dex": dex})
    return {
        asset["name"]: {
            "szDecimals": asset["szDecimals"],
            "markPx": ctx.get("markPx"),
            "maxLeverage": asset.get("maxLeverage"),
        }
        for asset, ctx in zip(meta["universe"], ctxs)
    }


def fetch_taker_fee(info, address: str) -> Decimal:
    fees = info.user_fees(address)
    return Decimal(str(fees["userCrossRate"]))


def load_agent_wallet():
    """Load the API (agent) wallet. The key is never printed or logged."""
    import eth_account

    key = os.environ.get(ENV_KEY, "").strip()
    if not key:
        sys.exit(f"{ENV_KEY} is not set (put it in .env or the environment). See README.md.")
    try:
        return eth_account.Account.from_key(key)
    except Exception:  # pylint: disable=broad-except
        # Deliberately no exception detail: it could echo key material.
        sys.exit(f"{ENV_KEY} is not a valid private key (expected 0x + 64 hex characters).")


def extract_oid(status: Any) -> Optional[int]:
    if isinstance(status, dict):
        for v in status.values():
            if isinstance(v, dict) and "oid" in v:
                return int(v["oid"])
    return None


def order_status(info, address: str, oid: int) -> str:
    """'open', 'triggered', 'filled', 'canceled', ... or 'unknown'."""
    try:
        res = info.query_order_by_oid(address, oid)
    except Exception as e:  # pylint: disable=broad-except
        print(f"  ! could not query order {oid}: {e}", file=sys.stderr)
        return "unknown"
    if res.get("status") != "order":
        return "unknown"
    return str(res["order"].get("status", "unknown"))


# --------------------------------------------------------------------------
# Presentation
# --------------------------------------------------------------------------


def fmt(d: Optional[Decimal], places: int = 2) -> str:
    return "-" if d is None else f"{d:,.{places}f}"


def print_positions(positions: List[Position]) -> None:
    hdr = f"{'ASSET':<14}{'SIDE':<6}{'SIZE':>14}{'ENTRY':>14}{'MARK':>14}{'LEV':>12}{'MARGIN $':>12}{'uPnL $':>12}{'ROE %':>9}{'LIQ PX':>14}{'TO LIQ %':>10}"
    print(hdr)
    print("-" * len(hdr))
    for p in positions:
        lev = f"{p.leverage.normalize():f}x {p.leverage_type[:5]}"
        # Distance the mark must move against the position to reach liquidation.
        liq = f"{round_price(p.liquidation_px, p.sz_decimals).normalize():f}" if p.liquidation_px else "-"
        dist = f"{abs(p.liquidation_px / p.mark_px - 1) * 100:.1f}" if p.liquidation_px else "-"
        print(
            f"{p.coin:<14}{'LONG' if p.is_long else 'SHORT':<6}{p.size.normalize():>14f}"
            f"{p.entry_px.normalize():>14f}{p.mark_px.normalize():>14f}{lev:>12}"
            f"{fmt(p.margin_used):>12}{fmt(p.unrealized_pnl):>12}{p.roe * 100:>+9.1f}"
            f"  {liq:>12}{dist:>10}"
        )


def print_plans(plans: List[Plan], cfg: Config) -> None:
    for pl in plans:
        p = pl.position
        head = f"{p.coin} {'LONG' if p.is_long else 'SHORT'}"
        if pl.action == "place":
            kind = "market" if pl.is_market else "limit"
            dist = (pl.trigger_px / p.mark_px - 1) * 100
            print(
                f"  [PLACE] {head}: {'SELL' if p.is_long else 'BUY'} {pl.size.normalize():f} {p.coin} "
                f"reduce-only TP-{kind}, trigger {pl.trigger_px.normalize():f} "
                f"({dist:+.2f}% from mark), limit {pl.limit_px.normalize():f}, "
                f"≈${pl.notional:,.2f}  [level {pl.level}: +{cfg.threshold * pl.level:.0%} on margin]"
            )
        else:
            target = f" (level {pl.level} trigger {pl.trigger_px.normalize():f})" if pl.trigger_px else ""
            print(f"  [SKIP ] {head}{target}")
        for n in pl.notes:
            print(f"          - {n}")
        for w in pl.warnings:
            print(f"          ! WARNING: {w}")


# --------------------------------------------------------------------------
# One reconcile + plan (+ place) cycle
# --------------------------------------------------------------------------


def run_cycle(info, exchange, address: str, dexs: List[str], cfg: Config, args, state: Dict[str, Any], confirm) -> None:
    """exchange is None in dry-run. confirm(plans) -> bool gates sending."""
    positions: List[Position] = []
    open_orders: List[Dict[str, Any]] = []
    for dex in dexs:
        ctx = fetch_ctx(info, dex)
        positions += parse_positions(info.user_state(address, dex), dex, ctx)
        open_orders += info.frontend_open_orders(address, dex)

    if args.coins:
        wanted = {c.upper() for c in args.coins}
        positions = [p for p in positions if p.coin.upper() in wanted]

    print(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')}  {len(positions)} open position(s) ===")
    if positions:
        print_positions(positions)

    live = exchange is not None
    open_oids = {o.get("oid") for o in open_orders}
    by_coin = {p.coin: p for p in positions}

    # --- reconcile tracked orders -------------------------------------------------
    for coin in list(state.keys()):
        st = state[coin]
        pos = by_coin.get(coin)
        tracked = st.get("open")
        if pos is None and args.coins and coin.upper() not in {c.upper() for c in args.coins}:
            continue  # filtered out this run, leave untouched
        if pos is None or pos.identity != st.get("identity"):
            why = "position closed" if pos is None else "entry/side/leverage changed"
            print(f"  ~ {coin}: {why}; resetting ladder")
            if tracked and tracked["oid"] in open_oids:
                if live:
                    res = exchange.cancel(coin, tracked["oid"])
                    print(f"    cancelled stale TP oid {tracked['oid']}: {res.get('status')}")
                    open_orders = [o for o in open_orders if o.get("oid") != tracked["oid"]]
                else:
                    print(f"    (dry-run) would cancel stale TP oid {tracked['oid']}")
            if live:
                del state[coin]
            continue
        if tracked and tracked["oid"] not in open_oids:
            status = order_status(info, address, tracked["oid"])
            if status == "filled":
                print(f"  ~ {coin}: level {tracked['level']} TP filled (oid {tracked['oid']})")
                if live:
                    st["last_filled_level"] = tracked["level"]
                    st["open"] = None
                    st["failures"] = 0
            elif status in ("open", "triggered", "unknown"):
                pass  # triggered-but-not-yet-filled, or transient: check again next cycle
            else:
                print(f"  ~ {coin}: tracked TP oid {tracked['oid']} ended as '{status}' without filling")
                if live:
                    st["open"] = None
                    st["failures"] = st.get("failures", 0) + 1

    # --- plan -----------------------------------------------------------------------
    plans = []
    for pos in positions:
        st = state.get(pos.coin, {})
        if st.get("identity") not in (None, pos.identity):
            st = {}
        start_level = int(st.get("last_filled_level", 0)) + 1
        tracked = st.get("open")
        if tracked and (tracked["oid"] in open_oids or order_status(info, address, tracked["oid"]) == "triggered"):
            pl = Plan(position=pos, level=tracked["level"], trigger_px=Decimal(tracked["trigger_px"]))
            pl.notes.append(f"tracked TP still working (oid {tracked['oid']}, size {tracked['sz']})")
        elif st.get("failures", 0) >= MAX_CONSECUTIVE_FAILURES:
            pl = Plan(position=pos)
            pl.warnings.append(
                f"{st['failures']} consecutive TP orders ended without filling; not re-arming. "
                f"Investigate, then remove '{pos.coin}' from {args.state_file}"
            )
        else:
            pl = build_plan(pos, cfg, start_level, open_orders)
            if start_level > 1:
                pl.notes.append(f"levels 1..{start_level - 1} already filled for this entry")
        plans.append(pl)

    if not plans:
        return
    fee_note = {"none": "no fees", "exit": "net of exit fee", "roundtrip": "net of entry+exit fees"}[cfg.fee_mode]
    print(
        f"\nPlan: trim {cfg.fraction:.4%} of each position per +{cfg.threshold:.0%} return on margin "
        f"({fee_note}, taker {cfg.taker_fee * 10000:.2f} bps)"
    )
    print_plans(plans, cfg)

    to_place = [pl for pl in plans if pl.action == "place"]
    validate_wires(to_place)
    if not live:
        print("\nDRY RUN - nothing was sent. Re-run with --execute to place these orders.")
        return
    if not to_place:
        return
    if not confirm(to_place):
        print("Not confirmed - nothing was sent.")
        return

    # --- place ----------------------------------------------------------------------
    from hyperliquid.utils.types import Cloid

    for pl in to_place:
        p = pl.position
        cloid = new_cloid()
        order_type = {"trigger": {"triggerPx": float(pl.trigger_px), "isMarket": pl.is_market, "tpsl": "tp"}}
        try:
            res = exchange.order(
                p.coin,
                not p.is_long,  # sell to reduce a long, buy to reduce a short
                float(pl.size),
                float(pl.limit_px),
                order_type,
                reduce_only=True,
                cloid=Cloid.from_str(cloid),
            )
        except Exception as e:  # pylint: disable=broad-except
            print(f"  x {p.coin}: request failed: {e}")
            continue
        if res.get("status") != "ok":
            print(f"  x {p.coin}: rejected: {res.get('response', res)}")
            continue
        status = res["response"]["data"]["statuses"][0]
        if isinstance(status, dict) and "error" in status:
            print(f"  x {p.coin}: rejected: {status['error']}")
            continue
        oid = extract_oid(status)
        if oid is None:  # e.g. "waitingForTrigger": look the order up by cloid
            try:
                q = info.query_order_by_cloid(address, Cloid.from_str(cloid))
                oid = int(q["order"]["order"]["oid"])
            except Exception:  # pylint: disable=broad-except
                oid = None
        print(f"  ✓ {p.coin}: TP placed, oid {oid}, trigger {pl.trigger_px.normalize():f}, size {pl.size.normalize():f}")
        st = state.get(p.coin)
        if not st or st.get("identity") != p.identity:
            st = {"identity": p.identity, "last_filled_level": 0, "failures": 0}
        if oid is not None:
            st["open"] = {
                "oid": oid,
                "cloid": cloid,
                "level": pl.level,
                "trigger_px": str(pl.trigger_px),
                "sz": str(pl.size),
            }
        state[p.coin] = st


def validate_wires(plans: List[Plan]) -> None:
    """Run planned orders through the SDK's wire encoder so precision problems
    surface in dry-run instead of at send time."""
    from hyperliquid.utils.signing import float_to_wire

    for pl in plans:
        for name, v in (("size", pl.size), ("trigger", pl.trigger_px), ("limit", pl.limit_px)):
            try:
                float_to_wire(float(v))
            except ValueError:
                pl.action = "skip"
                pl.warnings.append(f"{name} {v} cannot be encoded for the API; skipped")


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def pct(s: str) -> Decimal:
    return Decimal(s) / 100


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--address", help=f"account (master) address holding the positions; default ${ENV_ADDRESS}")
    ap.add_argument("--threshold", type=pct, default=Decimal(1), metavar="PCT",
                    help="return on margin per level, in percent (default 100)")
    ap.add_argument("--fraction", type=pct, default=Decimal("0.01"), metavar="PCT",
                    help="percent of current position size per order (default 1)")
    ap.add_argument("--fee-mode", choices=["none", "exit", "roundtrip"], default="exit",
                    help="push the target out so the return is net of fees (default: exit)")
    ap.add_argument("--taker-fee-bps", type=Decimal, metavar="BPS",
                    help="override the taker fee (default: your rate from the API)")
    ap.add_argument("--limit-slippage", type=pct, metavar="PCT",
                    help="place TP-limit orders with the limit this far through the trigger "
                         "(default: TP-market, exchange applies 10%% tolerance)")
    ap.add_argument("--bump-to-min", action="store_true",
                    help="if the fraction is below the $10 minimum, use the minimum size instead of skipping")
    ap.add_argument("--coins", nargs="+", metavar="COIN", help="only these assets")
    ap.add_argument("--dex", action="append", default=[], metavar="NAME",
                    help="also scan a HIP-3 builder-deployed perp dex (repeatable), e.g. --dex xyz")
    ap.add_argument("--testnet", action="store_true", help="use Hyperliquid testnet")
    ap.add_argument("--positions-only", action="store_true", help="print positions and exit")
    ap.add_argument("--execute", action="store_true",
                    help="actually place orders (after a typed confirmation). Without this: dry-run")
    ap.add_argument("--watch", action="store_true",
                    help="keep running and re-arm the next level after a TP fills")
    ap.add_argument("--interval", type=int, default=30, metavar="SEC", help="watch poll interval (default 30)")
    ap.add_argument("--state-file", default=".hl_tp_state.json", help="ladder state (default %(default)s)")
    args = ap.parse_args(argv)
    if not Decimal(0) < args.fraction <= 1:
        ap.error("--fraction must be in (0, 100]")
    if args.threshold <= 0:
        ap.error("--threshold must be positive")
    if args.limit_slippage is not None and not Decimal(0) <= args.limit_slippage < 1:
        ap.error("--limit-slippage must be in [0, 100)")
    if args.interval < 5:
        ap.error("--interval must be at least 5 seconds")
    return args


def main(argv=None) -> int:
    args = parse_args(argv)
    load_env_file()

    address = (args.address or os.environ.get(ENV_ADDRESS, "")).strip()
    if not is_address(address):
        sys.exit(f"Provide the account address with --address or ${ENV_ADDRESS} (0x + 40 hex characters).")

    from hyperliquid.info import Info
    from hyperliquid.utils import constants
    from hyperliquid.utils.error import ServerError

    base_url = constants.TESTNET_API_URL if args.testnet else constants.MAINNET_API_URL
    dexs = [""] + [d for d in args.dex if d]
    info = Info(base_url, skip_ws=True, perp_dexs=dexs)
    net = "TESTNET" if args.testnet else "MAINNET"
    print(f"Hyperliquid {net} | account {address} | dexs: {', '.join(d or '(main)' for d in dexs)}")

    if args.taker_fee_bps is not None:
        taker_fee = args.taker_fee_bps / 10000
    elif args.fee_mode == "none":
        taker_fee = Decimal(0)
    else:
        taker_fee = fetch_taker_fee(info, address)
    cfg = Config(args.threshold, args.fraction, args.fee_mode, taker_fee, args.limit_slippage, args.bump_to_min)

    if args.positions_only:
        positions = []
        for dex in dexs:
            positions += parse_positions(info.user_state(address, dex), dex, fetch_ctx(info, dex))
        if args.coins:
            positions = [p for p in positions if p.coin.upper() in {c.upper() for c in args.coins}]
        print_positions(positions) if positions else print("No open positions.")
        return 0

    state_path = Path(args.state_file)
    state_key = f"{net}:{address.lower()}"
    all_state = load_state(state_path)
    state = all_state.setdefault(state_key, {})

    exchange = None
    if args.execute:
        if not sys.stdin.isatty():
            sys.exit("--execute needs an interactive terminal for the confirmation prompt.")
        from hyperliquid.exchange import Exchange

        wallet = load_agent_wallet()
        if wallet.address.lower() == address.lower():
            print("! WARNING: the signing key is the account's own key, not an API wallet. "
                  "An API wallet cannot withdraw funds; prefer one.")
        else:
            print(f"Signing with API wallet {wallet.address}")
        exchange = Exchange(wallet, base_url, account_address=address, perp_dexs=dexs)

    confirmed_watch = {"ok": False}

    def confirm(to_place: List[Plan]) -> bool:
        if confirmed_watch["ok"]:
            return True
        n = len(to_place)
        if args.watch:
            print(f"\nWATCH MODE: this will send {n} order(s) now and then keep placing new TP "
                  f"orders automatically, without asking again, until you stop it (Ctrl-C).")
            phrase = "watch"
        else:
            print(f"\nAbout to send {n} reduce-only TP order(s) to Hyperliquid {net}.")
            phrase = "yes"
        answer = input(f"Type '{phrase}' to proceed: ").strip().lower()
        if answer == phrase:
            confirmed_watch["ok"] = args.watch
            return True
        if args.watch:
            sys.exit("Not confirmed - nothing was sent.")
        return False

    try:
        while True:
            try:
                run_cycle(info, exchange, address, dexs, cfg, args, state, confirm)
            except (OSError, ServerError) as e:  # requests' network errors derive from OSError
                if not args.watch:
                    raise
                print(f"! network error, will retry: {e}", file=sys.stderr)
            if exchange is not None:
                save_state(state_path, all_state)
            if not args.watch:
                break
            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped. Orders already placed remain on the exchange.")
        if exchange is not None:
            save_state(state_path, all_state)
    return 0


if __name__ == "__main__":
    sys.exit(main())
