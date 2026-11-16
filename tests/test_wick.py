from decimal import Decimal as D

from hl_wick_trader import Candle, Rule, backtest, detect, sellable

RULE = Rule(lookback=10, multiple=D(3), min_move=D("0.003"))


def series(*last):
    """10 quiet candles (+-0.05%) then the given (open, high, low, close) candles."""
    cs = [Candle(i * 60000, D(100), D("100.1"), D("99.9"), D("100.05") if i % 2 else D("99.95")) for i in range(10)]
    for j, (o, h, l, c) in enumerate(last):
        cs.append(Candle((10 + j) * 60000, D(str(o)), D(str(h)), D(str(l)), D(str(c))))
    return cs


def test_detect_down_up_and_quiet():
    assert detect(series((100, 100, 98.9, 99)), 10, RULE) == -1
    assert detect(series((100, 101.1, 100, 101)), 10, RULE) == 1
    assert detect(series((100, 100.2, 100, 100.2)), 10, RULE) == 0  # 4x baseline but under min-move
    assert detect(series((100, 100, 98.9, 99)), 5, RULE) == 0  # not enough history


def test_sellable_never_at_a_loss():
    lots = [{"px": "100", "sz": "1"}, {"px": "90", "sz": "1"}]
    assert sellable(lots, D(95), D("0.0005"), D(0)) == [1]
    assert sellable(lots, D("100.05"), D("0.0005"), D(0)) == [1]  # gain smaller than fees
    assert sellable(lots, D(101), D("0.0005"), D(0)) == [0, 1]


def test_backtest_buy_then_sell():
    cs = series((100, 100, 98.9, 99), (99, 99.2, 98.5, 99.1), (99.1, 100.3, 99.1, 100.2), (100.2, 100.5, 100, 100.3))
    r = backtest(cs, Rule(10, D(3), D("0.003")), 2, D(50), D(100), D(0), D(0))
    assert (r["buys"], r["sells"], r["open_lots"]) == (1, 1, 0)
    assert r["realized"] == D("0.50") * (D("100.2") - D(99))


def test_backtest_holds_when_underwater():
    cs = series((100, 100, 98.9, 99), (99, 99, 97, 97.5), (97.5, 98.6, 97.5, 98.5), (98.5, 98.6, 98.4, 98.5))
    r = backtest(cs, RULE, 2, D(50), D(60), D(0), D(0))  # cap blocks the second down candle
    assert (r["buys"], r["buys_capped"], r["sells"], r["sells_blocked"]) == (1, 1, 0, 1)
    assert (r["open_lots"], r["underwater_lots"]) == (1, 1)


def test_volume_condition_and_bid_share():
    from hl_wick_trader import bid_share
    cs = series((100, 100, 98.9, 99))
    for c in cs:
        c.v = D(10)
    rule = Rule(10, D(3), D("0.003"), vol_multiple=D(3))
    assert detect(cs, 10, rule) == 0  # big move, ordinary volume
    cs[-1].v = D(40)
    assert detect(cs, 10, rule) == -1
    book = {"levels": [[{"px": "99.9", "sz": "3"}, {"px": "90", "sz": "100"}], [{"px": "100.1", "sz": "1"}]]}
    assert round(bid_share(book, D("0.005")), 2) == D("0.75")  # the far bid is outside the band
