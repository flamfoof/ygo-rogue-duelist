"""Stall decks (assets/data/stall-opponents.json): every opponent deck that runs a card stopping most attacks is on the
list, so it appears less often (user, 2026-12-28)."""

import json

import content
import game_path
import stall_weights

STALL_CARDS = {
    44656491: "Messenger of Peace",
    85742772: "Gravity Bind",
    3136426: "Level Limit - Area B",
    17078030: "Wall of Revealing Light",
}
# Tier -> (round, loop) at which content.opponent_record deals that tier's deck.
TIER_ROUNDS = {1: (1, 0), 2: (3, 0), 3: (6, 0), 4: (1, 1)}
ALIASES = json.loads((game_path.DATA / "card-aliases.json").read_text("utf8"))


def stall_decks():
    """(opponent, tier) of every deck the game deals that has one of the cards."""
    opponents = (
        set(content.GAME_DECKS)
        | set(content.TIER_EXCLUSIVE_OPPONENTS)
        | set(content.UC_OPPONENTS)
    )
    for opponent in sorted(opponents):
        for tier, (round_index, loop) in TIER_ROUNDS.items():
            try:
                deck = content.opponent_record(round_index, opponent, loop)
            except (ValueError, KeyError):
                continue  # this opponent has no deck in the tier
            if any(
                ALIASES.get(str(card), card) in STALL_CARDS for card in deck["main"]
            ):
                yield opponent, tier


def test_every_deck_with_a_stall_card_is_tagged():
    decks = list(stall_decks())
    assert len(decks) > 40
    untagged = [deck for deck in decks if deck not in stall_weights.STALL]
    assert not untagged, "add these to assets/data/stall-opponents.json"


def test_stall_weight():
    assert stall_weights.WEIGHT == 0.3
