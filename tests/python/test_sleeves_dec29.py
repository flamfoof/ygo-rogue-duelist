"""Sleeves added on 2026-12-29: Lumen's Call, Breaker the Magical Warrior and Sacred Phoenix of Nephthys."""

import json

import game_path
import sleeve_progress

LANGUAGES = ("de", "es", "fr", "it", "pt", "ja", "ko", "zh", "zh-tw", "ar", "tr")
NEW_SLEEVES = (
    "lumens-call",
    "breaker-the-magical-warrior",
    "sacred-phoenix-of-nephthys",
)


def _earned_by_duel(won, **metrics):
    run = {}
    event = {"kind": "sleeve_metrics", **metrics}
    sleeve_progress.duel(run, {"events": [event], "lp": 8000}, won, {})
    return "breaker-the-magical-warrior" in run.get("sleeve_feats", [])


def test_lumens_call_is_unlocked_from_the_start():
    earned = sleeve_progress.evaluate({})
    assert "lumens-call" in earned
    assert not {"breaker-the-magical-warrior", "sacred-phoenix-of-nephthys"} & set(
        earned
    )


def test_breaker_needs_a_win_without_destroying_spells_or_traps():
    assert _earned_by_duel(True, oppBackrowDestroyed=0)
    assert not _earned_by_duel(True, oppBackrowDestroyed=1)
    assert not _earned_by_duel(False, oppBackrowDestroyed=0)
    assert not _earned_by_duel(True)  # an older client does not report the count


def test_owning_the_fused_relic_unlocks_the_phoenix():
    assert "sacred-phoenix-of-nephthys" in sleeve_progress.evaluate(
        {}, {"artifacts": ["sacred_phoenix"]}
    )
    assert "sacred-phoenix-of-nephthys" not in sleeve_progress.evaluate(
        {}, {"artifacts": ["phoenix_rebirth"]}
    )


def test_pictures_and_translations_exist():
    rows = {sleeve["id"]: sleeve for sleeve in sleeve_progress.SLEEVES}
    pictures = game_path.DATA.parent / "img/sleeves/cards"
    for sleeve_id in NEW_SLEEVES:
        assert (pictures / f"{sleeve_id}.jpg").exists(), sleeve_id
        for language in LANGUAGES:
            table = json.loads(
                (game_path.DATA / f"i18n/ui/{language}.json").read_text(encoding="utf8")
            )
            assert table.get(rows[sleeve_id]["text"]), (sleeve_id, language)
