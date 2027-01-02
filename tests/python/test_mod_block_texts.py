"""Card texts of the Mod Maker blocks say what the engine does (settings sweep of Dec 26, 2026): a block that looks only
at the Monster Zones names monsters, not cards."""

import mod_blocks
import mod_hooks
import pytest


def _text(piece):
    spec = mod_blocks.spec_of(piece)
    return mod_blocks.say(spec["text"], mod_blocks.filled(piece), spec)


@pytest.mark.parametrize(
    "piece, words",
    [
        ({"k": "count_cards"}, "you control at least 1 monster"),
        ({"k": "compare_cards"}, "more monsters on your field"),
        ({"k": "draw_per_card"}, "each monster you control"),
        ({"k": "counters_on_all"}, "each face-up monster on the field"),
        ({"k": "count_cards", "zone": "gy"}, "1 card in your GY"),
    ],
)
def test_monster_zone_blocks_name_monsters(piece, words):
    assert words in _text(piece)


def test_target_clause_names_monsters_in_the_monster_zones():
    spec = mod_blocks.BLOCKS["target_negate"]
    piece = mod_blocks.filled({"k": "target_negate"})
    assert mod_blocks.say(spec["tclause"], piece, spec) == (
        "target 1 face-up monster your opponent controls"
    )


def test_zero_is_a_value_of_an_exact_stat():
    assert "with 0 ATK" in _text({"k": "count_cards", "atk_eq": 0})


def test_a_block_card_mentions_the_cards_its_text_names():
    class Game:
        BY_NAME = {"Kuriboh": {"id": 40640057}, "Test Card": {"id": 1}}

    text = 'Add 1 "Kuriboh" to your hand. You can only use "Test Card" once. "Nobody"'
    assert mod_hooks.mentioned_cards({"id": 1}, text, Game) == [40640057]
