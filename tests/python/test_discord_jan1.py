"""Discord reports of 2027-01-01: the Spirit Reaper sleeve counts earlier runs, and losing to Gun names the relic."""

import loss_reason
import relics_dec24b
import sleeve_progress


def _history(**changes):
    row = {"challenge_level": -1, "result": "complete", "secret_challenge": None}
    return {"run_history": [row | changes]}


def test_spirit_reaper_counts_runs_won_before_the_sleeve():
    assert "spirit-reaper" in sleeve_progress.evaluate(_history())


def test_spirit_reaper_needs_a_win_on_level_minus_one():
    for changes in (
        {"result": "lost"},
        {"challenge_level": 0},
        {"secret_challenge": "relicless"},
    ):
        assert "spirit-reaper" not in sleeve_progress.evaluate(_history(**changes))


def test_gun_is_named_on_the_defeat_screen():
    loss = loss_reason.describe({"reason": relics_dec24b.GUN_WIN_REASON}, {})
    assert loss["text"] == 'Defeated by the effect of "Gun"'
