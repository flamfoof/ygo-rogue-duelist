"""Autobattle (user, 2026-12-31): the CPU plays the player's Duels (android/web/src/duel/autobattle.js).

A Duel in which the CPU answered even one prompt counts for the run, its coins and every achievement and card sleeve, like
the player's own (user, 2027-01-01), and for records and Ultimate Collector too (user, 2027-01-02). Only the global win
rates leave its run out (global-stats.js runResult). Millennium Puzzlebox does not count as Autobattle.

The client marks the answer it sends (mobile_backend "response"); the mark stays on the saved Duel, so closing the game
does not lose it.
"""

from game_types import Run

MARK = "autobattled"  # on run["mobile_duel"], the Duel's result and the run


def mark_duel(run: Run) -> None:
    """The CPU answered a prompt of the Duel being played."""
    run["mobile_duel"][MARK] = True


def duel_marked(run: Run) -> bool:
    """Whether the CPU answered a prompt of the Duel being played."""
    return bool((run.get("mobile_duel") or {}).get(MARK))


def played(result) -> bool:
    """Whether the CPU answered a prompt of this finished Duel."""
    return bool(result.get(MARK))
