"""Random relics for the opponents of a large Tag team, which would otherwise outgrow them: the team shares every relic its
players bring and buy. tag_campaign.prepare draws them for each duel; the client shows run['opponent_relics'].
"""

from functools import lru_cache

import approved_relics as ar
import content
import draft_relics
import easy_mode
import passives
import tag_team
from game_types import Rng, Run

# One more every second duel, up to this many. Bosses always have this many, on top of the relic of their own.
MOST = 3
DUELS_PER_RELIC = 2
DUELS_PER_BOSS = 3
RELICLESS_LEVEL = -1
# These copy or change other relics, or set both players' opening hands.
LEFT_OUT = frozenset({"magic_mirror", "blank_relic", *draft_relics.OPENING})


@lru_cache(maxsize=1)
def pool():
    """The relics opponents can have: those of Draft Duels, so they all work for either side of a duel."""
    return tuple(key for key in draft_relics.eligible() if key not in LEFT_OUT)


def count(run: Run) -> int:
    """How many random relics the opponents of this run's next duel have."""
    if (
        not tag_team.large_team(run)
        or easy_mode.active(run)
        or run.get("challenge_level") == RELICLESS_LEVEL
    ):
        return 0
    duel = run["round"] + 1
    if run.get("loop") or duel % DUELS_PER_BOSS == 0:
        return MOST
    return min(MOST, duel // DUELS_PER_RELIC)


def draw(run: Run, rng: Rng) -> list:
    """Different random relics for the next duel; rarer ones come up less often, as in Draft Duels."""
    wanted = count(run)
    left = list(pool()) if wanted else []
    drawn = []
    while left and len(drawn) < wanted:
        key = rng.choices(left, weights=[draft_relics.weight(k) for k in left])[0]
        left.remove(key)
        drawn.append(key)
    return drawn


def script(relics, character, cards) -> str:
    """Lua that gives the opponents' side `relics`; `cards` are all cards of their Decks."""
    if not relics:
        return ""
    run = draft_relics._base(character)
    run.update(artifacts=list(relics), pool=cards, selected=list(range(len(cards))))
    lines = passives.multiplayer_script(run, 1).split("\n")
    # The duel's own script already has these two lines (passives.script).
    return "\n".join(
        line
        for line in lines
        if not line.startswith(("-- SHADOW_RUN_AI", "-- SHADOW_RUN_RNG"))
    )


def opening_hand(relics, cards: int) -> int:
    """The opponents' opening hand with `relics`, from `cards` without them."""
    extra = sum(
        content.ART_INFO[key]["amount"]
        for key in relics
        if content.ART_INFO[key].get("effect") == "opening"
    )
    return ar.opening({"artifacts": list(relics), "mirror_copy": None}, cards + extra)
