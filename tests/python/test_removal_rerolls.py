"""Spell/Trap removal singles double in weight with every shop reroll (user, 2026-12-31: "2x, 4x, 8x, 16x") and stop at x16."""

import random

import campaign as g
import shop_rewards

SHOPS = 40


def removal_per_shop(rerolls):
    """The average number of removal singles in the stock of the reroll number `rerolls` (0: the first general stock)."""
    run = g.new_run(0, random.Random(1), 0)
    run.update(selected=list(range(len(run["pool"]))), round=4, opponent=2)
    found = 0
    for seed in range(SHOPS):
        run["shop_visit_rerolls"] = max(0, rerolls - 1)
        g.restock(run, random.Random(seed), reroll=rerolls > 0)
        found += sum(
            shop_rewards.removes_backrow(g.BY_ID[item["id"]])
            for item in run["shop"]
            if item["kind"] == "single"
        )
    return found / SHOPS


def test_the_weight_doubles_per_reroll():
    weights = [shop_rewards.removal_reroll_weight(n) for n in range(5)]
    assert weights == [1, 2, 4, 8, 16]


def test_the_weight_stops_at_its_limit():
    assert shop_rewards.removal_reroll_weight(5) == 16
    assert shop_rewards.removal_reroll_weight(1000) == 16


def test_rerolls_bring_more_removal():
    assert 1 <= removal_per_shop(1) < removal_per_shop(4)
