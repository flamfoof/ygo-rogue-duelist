"""Autobattle (game/run/autobattle.py, user 2026-12-31): Duels the CPU played count like the player's own, records and Ultimate Collector included."""

import random

import autobattle
import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import collector
import run_records
import sleeve_progress
import storage

DECK_SIZE = 40


def finish(marked, round_number=8):
    """Wins one duel of a Normal run with a deck of monsters only, so 'normal_win' is met; returns the run."""
    rng = random.Random(1)
    run = g.new_run(0)
    monsters = [
        c["id"] for c in g.CARDS if c["data"]["type"] & 1 and not g.is_extra(c["id"])
    ]
    run["pool"] = monsters[:DECK_SIZE]
    run["selected"] = list(range(DECK_SIZE))
    run.update(stage="shop", round=round_number, active_seconds=600)
    g.routes(run, rng)
    run["opponent"] = run["routes"][0]
    g.prepare_duel(run, rng)
    result = {
        "protocol": 1,
        "id": run["duel"]["id"],
        "winner": 0,
        "lp": run["lp"],
        "events": [
            {"kind": "damage", "amount": 8000},
            {"kind": "sleeve_metrics", "summons": 1, "coinsTossed": 3},
        ],
        "reason": 1,
    }
    if marked:
        result[autobattle.MARK] = True
    g.finish_duel(run, result, rng)
    return run


def test_off_by_default_and_kept(save_dir):
    assert storage.default_settings()["autobattle"] is False
    (save_dir / "settings.json").write_text('{"autobattle": true}')
    assert storage.settings()["autobattle"] is True


def test_the_answer_marks_the_saved_duel():
    run = {"mobile_duel": {"responses": []}}
    assert not autobattle.duel_marked(run)
    autobattle.mark_duel(run)
    assert autobattle.duel_marked(run)
    assert not autobattle.duel_marked({})


def test_a_marked_win_earns_achievements_and_a_personal_best():
    run = finish(marked=True)
    profile = storage.profile()
    assert run["stage"] == "complete" and run["autobattled"]
    assert run["last_gold"] > 0
    assert profile["wins"] == 1 and profile["victories"] == 1
    assert "normal_win" in run["character_challenges"]
    assert profile["sleeve_stats"]["coinsTossed"] == 3
    assert profile["relicless_shop"] == 1 and profile["frugal_run"] == 1
    assert profile["best_hit"] == 8000


def test_its_coins_count_towards_the_coin_sleeves():
    run = finish(marked=True, round_number=3)
    profile = {}
    sleeve_progress.observe(profile, run)
    assert profile["sleeve_stats"]["coins"] == run["last_gold"] > 0


def test_the_player_s_own_win_is_not_marked():
    run = finish(marked=False)
    profile = storage.profile()
    assert "autobattled" not in run
    assert "normal_win" in run["character_challenges"]
    assert profile["sleeve_stats"]["coinsTossed"] == 3
    assert profile["best_hit"] == 8000
    assert profile["relicless_shop"] == 1


def test_its_run_sets_records():
    earlier = {
        "id": "earlier:0",
        "result": "complete",
        "length": 9,
        "active_seconds": 9000,
        "stats": {"damage_dealt": 10},
    }
    run = {"stage": "complete", "active_seconds": 60, "stats": {}, "artifacts": []}
    run[autobattle.MARK] = True
    run_records.observe({"run_history": [earlier]}, run)
    assert [row["id"] for row in run["run_records"]] == ["seconds"]


def test_its_run_can_enter_ultimate_collector():
    run = finish(marked=True, round_number=3)
    storage.write(storage.run_path(1), run)
    data = collector.dispatch("import", {"source": 1, "slot": 1, "name": "Tester"})
    assert data["duelists"][-1]["name"] == "Tester"
