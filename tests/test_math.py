from decimal import Decimal as D

import pytest

from hl_partial_tp import (
    Config, Position, build_plan, round_price, round_size_down, target_price,
)


def test_target_no_fees():
    assert target_price(D(100), D(10), True, D(1)) == D(110)
    assert target_price(D(100), D(10), False, D(1)) == D(90)
    assert target_price(D(100), D(10), True, D(1), level=3) == D(130)


def test_target_net_of_fees_hits_threshold():
    e, lev, f = D(2000), D(20), D("0.00045")
    p = target_price(e, lev, True, D(1), exit_fee=f, entry_fee=f)
    assert (p - e) - f * p - f * e == pytest.approx(e / lev)
    p = target_price(e, lev, False, D(1), exit_fee=f, entry_fee=f)
    assert (e - p) - f * p - f * e == pytest.approx(e / lev)


def test_short_1x_unreachable():
    assert target_price(D(100), D(1), False, D(1)) <= 0


@pytest.mark.parametrize("px,szd,want", [
    ("1234.56", 0, "1234.6"), ("123456.7", 0, "123457"), ("0.0012345", 0, "0.001235"),
    ("0.012345", 1, "0.01235"), ("99999.6", 3, "100000"), ("65432.19", 5, "65432"),
    ("3.14159", 2, "3.1416"),
])
def test_round_price(px, szd, want):
    assert round_price(D(px), szd) == D(want)


def test_round_size():
    assert round_size_down(D("1.23999"), 3) == D("1.239")
    assert round_size_down(D("0.9"), 0) == D("0")


def pos(**kw):
    base = dict(coin="ETH", dex="", is_long=True, size=D("10"), entry_px=D(2000), leverage=D(20),
                leverage_type="cross", margin_used=D(1000), position_value=D(20000), unrealized_pnl=D(0),
                roe=D(0), liquidation_px=None, sz_decimals=4, mark_px=D(2010))
    base.update(kw)
    return Position(**base)


CFG = Config(D(1), D("0.01"), "none", D(0), None, False)


def test_plan_long():
    pl = build_plan(pos(), CFG, 1, [])
    assert (pl.action, pl.trigger_px, pl.size, pl.limit_px) == ("place", D(2100), D("0.1"), D(1890))


def test_plan_short_limit():
    cfg = Config(D(1), D("0.01"), "none", D(0), D("0.01"), False)
    pl = build_plan(pos(is_long=False, mark_px=D(1990)), cfg, 1, [])
    assert (pl.action, pl.trigger_px, pl.limit_px, pl.is_market) == ("place", D(1900), D(1919), False)


def test_plan_skips_passed_level_and_respects_start_level():
    assert build_plan(pos(mark_px=D(2150)), CFG, 1, []).level == 2
    assert build_plan(pos(), CFG, 3, []).trigger_px == D(2300)


def test_plan_below_minimum_warns_and_bump():
    small = pos(size=D("0.2"))  # 1% = 0.002 ETH = ~$4
    pl = build_plan(small, CFG, 1, [])
    assert pl.action == "skip" and "minimum" in pl.warnings[0]
    pl = build_plan(small, Config(D(1), D("0.01"), "none", D(0), None, True), 1, [])
    assert pl.action == "place" and pl.size * D(2010) >= 10 and pl.size <= small.size


def test_plan_dedupes_existing_order():
    o = {"coin": "ETH", "isTrigger": True, "reduceOnly": True, "side": "A",
         "orderType": "Take Profit Market", "triggerPx": "2100.0", "sz": "0.1", "oid": 1}
    assert build_plan(pos(), CFG, 1, [o]).action == "skip"
    o["side"] = "B"
    assert build_plan(pos(), CFG, 1, [o]).action == "place"
