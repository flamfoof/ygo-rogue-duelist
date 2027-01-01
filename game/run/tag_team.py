"""Numbers that depend on how many players a Tag run has. A three-player run carries run['tag_players'] = 3; runs without
it are solo or two-player Tag and keep their own numbers.
"""

from game_types import Run

TRIO = 3
# Tag's victory bonus (percent), extra booster packs per shop, and turns before the slow duel penalty starts later.
TRIO_VICTORY_BONUS = 50
TRIO_EXTRA_PACKS = 4
TRIO_SLOW_TURNS = 5
# Turns Final Countdown (and Time Limit) take longer with three players: 30 for 20 (long-countdown.js).
TRIO_COUNTDOWN_EXTRA = 10
# The most curses three bosses put on the team at once (the design's fallback: nine made the third boss too hard), and so
# each boss's share of them.
TRIO_CURSE_LIMIT = 6
TRIO_BOSS_CURSES = TRIO_CURSE_LIMIT // TRIO

# The opponents of a team of three gain a tenth of their usual LP with every duel.
ENEMY_LP_STEP = 10


def trio(run: Run) -> bool:
    """True for a three-player Tag run."""
    return run.get("tag_players") == TRIO


def boss_curses(run: Run, curses) -> list:
    """The curses one opponent brings, of those drawn for it."""
    return list(curses[:TRIO_BOSS_CURSES] if trio(run) else curses)


def active_curses(run: Run, curses) -> list:
    """The curses a duel applies, of those every opponent brings together."""
    return curses[:TRIO_CURSE_LIMIT] if trio(run) else curses


def life_points(run: Run, points: int) -> int:
    """LP a side starts with or heals up to: half as much again with three duelists (12000 for 8000)."""
    return points * TRIO // 2 if trio(run) else points


def enemy_life_points(run: Run, points: int) -> int:
    """LP the opponents start with: a team of three's LP, and a tenth of `points` more with every duel of the run."""
    if not trio(run):
        return points
    return life_points(run, points) + points * run.get("round", 0) // ENEMY_LP_STEP


def slow_turns(run: Run) -> int:
    """Turns a duel may take beyond the usual ones before it costs coins."""
    return TRIO_SLOW_TURNS if trio(run) else 0
