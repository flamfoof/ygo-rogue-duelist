"""Flags of 2027-01-01: a relic that changes the shop's prices costs what its own tag says."""

import random

import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import pytest

COINS = 500
TAG = 80


@pytest.fixture()
def run(tmp_path, monkeypatch):
    monkeypatch.setattr(g, "RUNTIME", tmp_path / "runtime")
    (tmp_path / "runtime").mkdir()
    run = g.new_run(0)
    run["stage"] = "shop"
    run["gold"] = COINS
    return run


@pytest.mark.parametrize("key", ["bargain", "cursed_rusted_compass"])
def test_a_price_relic_costs_its_own_tag(run, key):
    run["shop"] = [dict(kind="artifact", id=key, price=TAG, sold=False)]
    g.buy(run, 0, random.Random(1))
    assert key in run["artifacts"]
    assert run["gold"] == COINS - TAG
    assert run["stats"]["coins_spent"] == TAG
