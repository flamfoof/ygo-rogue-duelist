"""Numbers that depend on how many players a Tag run has. A run of three or four players carries run['tag_players']
with that number; runs without it are solo or two-player Tag and keep their own numbers.
"""

from game_types import Run

# The team sizes this file has numbers for; two-player Tag is not one of them.
LARGE_SIZES = (3, 4)
# Per player above two: extra turns before the slow duel penalty starts, and extra turns Final Countdown (and Time
# Limit) take (30 with three, 40 with four; long-countdown.js).
SLOW_TURNS_STEP = 5
COUNTDOWN_STEP = 10
# Tag's victory bonus (percent) per teammate: 50 with three players, 75 with four, as two players have 25.
VICTORY_BONUS_STEP = 25
# The most curses the bosses put on the team at once (the design's fallback: nine made the third boss too hard). Each
# boss brings an equal share.
CURSE_LIMIT = 6

# The opponents of a large team gain a tenth of their usual LP with every duel.
ENEMY_LP_STEP = 10


def large_team(run: Run) -> bool:
    """True for a Tag run of three or four players."""
    return run.get("tag_players") in LARGE_SIZES


def players_above_two(run: Run) -> int:
    """How many players a large team has beyond two; 0 for solo and two-player runs."""
    return run["tag_players"] - 2 if large_team(run) else 0


def extra_shop_packs(size: int) -> int:
    """Booster packs a large team's shop adds to solo's three: one per opponent, one per character, and one more."""
    return 2 * size - 2


def victory_bonus(size: int) -> int:
    """Percent more coins a large team earns for winning."""
    return VICTORY_BONUS_STEP * (size - 1)


def countdown_extra(run: Run) -> int:
    """Turns Final Countdown takes beyond the printed 20."""
    return COUNTDOWN_STEP * players_above_two(run)


def boss_curses(run: Run, curses) -> list:
    """The curses one opponent brings, of those drawn for it."""
    if not large_team(run):
        return list(curses)
    return list(curses[: CURSE_LIMIT // run["tag_players"]])


def duel_boss_curse_count(run: Run, count: int) -> int:
    """How many curses a player's boss duel draws: for a large team the ones their boss showed and no more."""
    if not large_team(run):
        return count
    return min(count, CURSE_LIMIT // run["tag_players"])


def active_curses(run: Run, curses) -> list:
    """The curses a duel applies, of those every opponent brings together."""
    return curses[:CURSE_LIMIT] if large_team(run) else curses


def life_points(run: Run, points: int) -> int:
    """LP a side starts with or heals up to: half of `points` per duelist (12000 or 16000 for 8000)."""
    return points * run["tag_players"] // 2 if large_team(run) else points


def enemy_life_points(run: Run, points: int) -> int:
    """LP the opponents start with: a large team's LP, and a tenth of `points` more with every duel of the run."""
    if not large_team(run):
        return points
    return life_points(run, points) + points * run.get("round", 0) // ENEMY_LP_STEP


def slow_turns(run: Run) -> int:
    """Turns a duel may take beyond the usual ones before it costs coins."""
    return SLOW_TURNS_STEP * players_above_two(run)
