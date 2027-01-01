"""Elo rating of Draft Duels (user, 2026-12-30): kept in the profile, so on the device and wherever the save is synced.

One change per set (first to 3 wins), sent by android/web/src/draft/draft-rating.js. Everyone starts at 1000. A set that
was started and never came back with a result was quit, and counts as a loss once the next one starts.

profile['draft_rating'] = {rating, played, sets: [{key, before, change}], pending: {key, opponent} or None}
"""

START = 1000
LOWEST, HIGHEST = 100, 4000
MOST_PER_SET = 32  # points a set between a sure winner and a sure loser would move; 16 between equals
SPREAD = 400  # the standard Elo scale: 400 points ahead means about 10 wins to 1 loss
SETS_KEPT = 200
KEY_MAX = 160


def clamp(value) -> int:
    """A rating someone sent, or START when it is not a number."""
    if type(value) is not int:
        return START
    return max(LOWEST, min(HIGHEST, value))


def read(profile) -> dict:
    """The saved rating with every value checked."""
    saved = profile.get("draft_rating")
    if not isinstance(saved, dict):
        saved = {}
    sets = [
        {name: row[name] for name in ("key", "before", "change")}
        for row in saved.get("sets") or []
        if isinstance(row, dict)
        and isinstance(row.get("key"), str)
        and type(row.get("before")) is int
        and type(row.get("change")) is int
    ]
    pending = saved.get("pending")
    if not isinstance(pending, dict) or not isinstance(pending.get("key"), str):
        pending = None
    played = saved.get("played")
    return {
        "rating": clamp(saved.get("rating")),
        "played": max(played if type(played) is int else 0, len(sets)),
        "sets": sets[-SETS_KEPT:],
        "pending": pending
        and {"key": pending["key"], "opponent": clamp(pending.get("opponent"))},
    }


def change(own: int, opponent: int, won: bool) -> int:
    """The points a set moves: more for beating a higher rating, at least 1."""
    expected = 1 / (1 + 10 ** ((opponent - own) / SPREAD))
    points = round(MOST_PER_SET * (won - expected))
    return max(1, points) if won else min(-1, points)


def _add(record: dict, key: str, points: int) -> None:
    before = record["rating"]
    record["rating"] = clamp(before + points)
    record["played"] += 1
    record["sets"].append(
        {"key": key, "before": before, "change": record["rating"] - before}
    )
    del record["sets"][:-SETS_KEPT]


def update(profile, entry) -> dict:
    """Count a set {key, opponent, won}; won is None when it has only started. A known key changes nothing."""
    record = read(profile)
    key = entry.get("key") if isinstance(entry, dict) else None
    if isinstance(key, str) and 0 < len(key) <= KEY_MAX:
        opponent, won = clamp(entry.get("opponent")), entry.get("won")
        if all(row["key"] != key for row in record["sets"]):
            quit_set = record["pending"]
            if quit_set and quit_set["key"] != key:
                lost = change(record["rating"], quit_set["opponent"], False)
                _add(record, quit_set["key"], lost)
            record["pending"] = {"key": key, "opponent": opponent}
            if won is not None:
                _add(record, key, change(record["rating"], opponent, won is True))
                record["pending"] = None
    profile["draft_rating"] = record
    return record


def merge(one, other) -> dict:
    """Two copies of a profile's rating as one: the longer history, plus the sets only the other copy has."""
    one, other = read({"draft_rating": one}), read({"draft_rating": other})
    if other["played"] > one["played"]:
        one, other = other, one
    known = {row["key"] for row in one["sets"]}
    shared = [i for i, row in enumerate(other["sets"]) if row["key"] in known]
    if shared or one["played"] == len(one["sets"]):
        for row in other["sets"][shared[-1] + 1 if shared else 0 :]:
            _add(one, row["key"], row["change"])
    done = {row["key"] for row in one["sets"]}
    pending = one["pending"] or other["pending"]
    one["pending"] = pending if pending and pending["key"] not in done else None
    return one
