"""The user's deck and pack changes of 2026-12-30: 30 opponents' decks lost power Spells and Traps, and Noah Kaiba's pack
swapped the Ritual Spells he cannot use and Hydro Pressure Cannon for Negate Attack, Magic Jammer and Giant Rex.
"""

import json

import campaign as g
import deck_files
import game_path
import pytest
from pack_odds import inspect_pack

DECK_SIZE = 40
NOAH = "DRAFT-NOAH-KAIBA"
# Deck name in data/decks/index.json -> (cards it gained, cards it lost completely).
CHANGED_DECKS = {
    "opponent-393-tier-1": (["Leo Wizard", "Dark Mirror Force"], ["Raigeki"]),
    "opponent-394-tier-1": (["Mind Control"], ["Snatch Steal", "Change of Heart"]),
    "opponent-403-tier-1": (["Backfire", "Inferno"], ["Trap Hole", "Heavy Storm"]),
    "opponent-414-tier-1": (["Time Machine"], ["Giant Red Seasnake"]),
    "opponent-416-tier-2": (["Smashing Ground"], ["Raigeki"]),
    "opponent-220-tier-3": (["Mystical Space Typhoon"], ["Change of Heart"]),
}


def _names(deck):
    by_id = {c["id"]: name for name, c in g.BY_NAME.items()}
    return [by_id.get(cid) for cid in deck["main"]]


@pytest.mark.parametrize("deck_name", CHANGED_DECKS)
def test_the_changed_decks_are_what_the_opponents_play(deck_name):
    gained, lost = CHANGED_DECKS[deck_name]
    names = _names(deck_files.read(deck_name, {}))
    assert len(names) == DECK_SIZE
    assert all(card in names for card in gained)
    assert not any(card in names for card in lost)


def test_every_opponent_deck_is_still_valid():
    index = json.loads((game_path.DATA / "decks/index.json").read_text(encoding="utf8"))
    for deck_name in index:
        deck_files.read(deck_name, {})  # raises ValueError for an invalid deck


def test_noah_kaibas_pack():
    names = {c["id"]: name for name, c in g.BY_NAME.items()}
    pulls = {
        names.get(row["id"]): row["chance"]
        for row in inspect_pack(NOAH, {})
        if not row.get("locked")
    }
    for card in ("Negate Attack", "Magic Jammer", "Giant Rex", "Shinato's Ark"):
        assert pulls.get(card, 0) > 0, card
    for card in ("Hydro Pressure Cannon", "Contract with the Abyss", "Earth Chant"):
        assert card not in pulls, card
