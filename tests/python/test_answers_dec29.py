"""The user's answers of 2026-12-29: every shadow relic is on the shadow list (Corrupted Ink was missing, so the normal
shop sold it for 0 coins), and the opening duel's burn cards deal 200 damage at most."""

import json
import random

import approved_relics as ar
import campaign
import content
import cursed_relics
import game_path

HINOTAMA = 46130346  # 500 damage
REPLACEMENTS = (96355986, 98045062)  # Enchanted Javelin, Enemy Controller


def test_every_shadow_relic_is_on_the_shadow_list():
    assert set(ar.CURSED_IDS) <= set(cursed_relics.approved())


def test_opening_decks_have_no_hinotama():
    decks = json.loads(
        (game_path.DATA / "tutorial-decks.json").read_text(encoding="utf8")
    )
    changed = [d for d in decks if all(c in d["main"] for c in REPLACEMENTS)]
    assert len(changed) == 12
    assert all(len(d["main"]) == 40 for d in changed)
    # What the opponents really play comes from data/decks/tutorial-*.ydk.
    for character, variant in content.TUTORIAL_OPPONENTS.items():
        deck = campaign.opponent_deck(0, random.Random(0), character, variant)
        assert HINOTAMA not in deck, character
        assert all(card in deck for card in REPLACEMENTS), character
