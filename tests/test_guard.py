from decimal import Decimal as D

from hl_margin_guard import Limits, liq_distance, margin_per_distance, plan_releases, plan_rescues, removable
from hl_partial_tp import Position

LIM = Limits(trigger=D("0.03"), restore_to=D("0.06"), donor_floor=D("0.15"), release_at=D("0.10"))
ML = {"AAA": D(20), "BBB": D(20), "CCC": D(20)}


def pos(coin, mark, liq, margin, size=D(10), lev=D(10), kind="isolated", is_long=True):
    return Position(coin=coin, dex="xyz", is_long=is_long, size=size, entry_px=D(100), leverage=lev,
                    leverage_type=kind, margin_used=D(margin), position_value=size * D(mark),
                    unrealized_pnl=D(0), roe=D(0), liquidation_px=D(liq) if liq else None,
                    sz_decimals=2, mark_px=D(mark))


def test_distance_and_margin_per_distance():
    p = pos("AAA", 100, 98, 30)
    assert liq_distance(p) == D("0.02")
    assert margin_per_distance(p, D(20)) == D(100) * 10 * (1 - D(1) / 40)
    assert margin_per_distance(pos("AAA", 100, 102, 30, is_long=False), D(20)) == D(100) * 10 * (1 + D(1) / 40)


def test_removable_respects_floor_and_exchange_rule():
    healthy = pos("BBB", 150, 90, 600)  # 40 % away, value 1500, required max(150, 150)
    by_floor = (D("0.4") - D("0.15")) * margin_per_distance(healthy, D(20))
    assert removable(healthy, D(20), D("0.15")) == (min(by_floor, D(450)) * D("0.98")).quantize(D("0.01"))
    assert removable(pos("BBB", 100, 90, 600), D(20), D("0.15")) == 0  # already inside the floor
    assert removable(pos("BBB", 150, 90, 150), D(20), D("0.15")) == 0  # no margin above the requirement
    assert removable(pos("BBB", 150, 90, 600, kind="cross"), D(20), D("0.15")) == 0


def test_rescue_uses_free_balance_first_then_donor():
    risk, donor = pos("AAA", 100, 98, 30), pos("BBB", 150, 90, 600)
    need = (D("0.04") * margin_per_distance(risk, D(20))).quantize(D("0.01"))  # 2 % -> 6 %
    moves, loans, _ = plan_rescues([risk, donor], ML, D(10), LIM, {})
    assert [(m.coin, m.usd) for m in moves] == [("BBB", -(need - 10)), ("AAA", need)]
    assert loans == {"AAA": [{"from": "free", "usd": "10.00"}, {"from": "BBB", "usd": str(need - 10)}]}
    moves, loans, _ = plan_rescues([risk, donor], ML, D(1000), LIM, {})
    assert [(m.coin, m.usd) for m in moves] == [("AAA", need)]  # free balance covers it; donor untouched


def test_rescue_reports_shortfall_and_ignores_safe_positions():
    risk, weak = pos("AAA", 100, 98, 30), pos("BBB", 100, 90, 600)
    moves, loans, notes = plan_rescues([risk, weak], ML, D(0), LIM, {})
    assert moves == [] and loans == {} and any("SHORT" in n for n in notes)
    assert plan_rescues([pos("AAA", 100, 95, 30)], ML, D(100), LIM, {})[0] == []  # 5 % away: no action


def test_release_returns_margin_to_donor_after_recovery():
    loans = {"AAA": [{"from": "free", "usd": "10"}, {"from": "BBB", "usd": "20"}]}
    still_low = pos("AAA", 100, 92, 400)
    assert plan_releases([still_low], ML, LIM, loans) == ([], loans, [])
    recovered, donor = pos("AAA", 120, 96, 400), pos("BBB", 150, 110, 400)
    moves, left, _ = plan_releases([recovered, donor], ML, LIM, loans)
    assert [(m.coin, m.usd) for m in moves] == [("AAA", D(-30)), ("BBB", D(20))] and left == {}
    moves, left, notes = plan_releases([donor], ML, LIM, loans)  # rescued position was closed
    assert moves == [] and left == {} and "closed" in notes[0]
