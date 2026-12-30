"""Opponents drawn less often in every tier (assets/data/rarer-opponents.json; user, 2026-12-30)."""

import json
import random

import campaign as g
import game_path
import stall_weights

SUBMITTER = "(UberTrainer3000,"  # how a row's source credits the deck's own player
YUGI = 0
SEEDS = 400
DUEL_2_ROUND = 1
DRAWS = 6000


def test_every_deck_by_the_submitter_is_listed():
    data = json.loads(
        (game_path.DATA / "tier-exclusive-opponents.json").read_text(encoding="utf8")
    )
    submitted = {
        row["character"]
        for row in data["opponents"]
        if SUBMITTER in (row.get("source") or "")
    }
    assert submitted == stall_weights.RARER, "update assets/data/rarer-opponents.json"


def test_weight_applies_in_every_tier_and_on_top_of_stall():
    rarer_stall = next(
        (o, t) for o, t in sorted(stall_weights.STALL) if o in stall_weights.RARER
    )
    plain = next(
        o
        for o in sorted(stall_weights.RARER)
        if all((o, t) not in stall_weights.STALL for t in range(5))
    )
    assert all(stall_weights.weight(plain, tier) == 0.5 for tier in range(5))
    assert stall_weights.weight(*rarer_stall) == 0.5 * stall_weights.WEIGHT


def test_drawn_half_as_often_as_a_normal_opponent():
    rarer, normal = min(stall_weights.RARER), -1
    rng = random.Random(1)
    drawn = [stall_weights.choice(rng, [rarer, normal], 1) for _ in range(DRAWS)]
    assert abs(drawn.count(rarer) / drawn.count(normal) - 0.5) < 0.06


def test_opponent_screen_still_shows_them_and_never_twice():
    seen = set()
    for seed in range(SEEDS):
        run = g.new_run(YUGI)
        run["round"] = DUEL_2_ROUND
        g.routes(run, random.Random(seed))
        assert len(set(run["routes"])) == len(run["routes"]) > 1
        seen |= set(run["routes"])
    assert seen & stall_weights.RARER
