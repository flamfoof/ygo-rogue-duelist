"""The Elo rating of Draft Duels (user, 2026-12-30): one change per set, quitting loses, 1000 at the start."""

import draft_rating
import mobile_backend  # noqa: F401  (the "draft-rating" command imports draft_rating from the same folder)
import storage


def play(profile, key, won, opponent=1000):
    return draft_rating.update(profile, {"key": key, "opponent": opponent, "won": won})


def test_everyone_starts_at_1000():
    assert draft_rating.read({})["rating"] == 1000


def test_a_set_between_equals_moves_16_points():
    assert play({}, "A", True)["rating"] == 1016
    assert play({}, "A", False)["rating"] == 984


def test_beating_a_stronger_player_gives_more():
    assert draft_rating.change(1000, 1400, True) > 16
    assert draft_rating.change(1400, 1000, True) < 16
    assert draft_rating.change(4000, 100, True) == 1


def test_a_set_counts_once():
    profile = {}
    play(profile, "A", None)
    play(profile, "A", True)
    for won in (True, None, False):
        record = play(profile, "A", won)
    assert (record["rating"], record["played"], record["pending"]) == (1016, 1, None)


def test_a_started_set_changes_nothing_until_it_is_quit():
    profile = {}
    assert play(profile, "A", None)["rating"] == 1000
    record = play(profile, "B", None)
    assert record["rating"] == 984
    assert record["pending"]["key"] == "B"


def test_bad_reports_and_saves_are_ignored():
    assert draft_rating.update({}, None)["played"] == 0
    assert play({}, "", True)["played"] == 0
    assert draft_rating.read({"draft_rating": {"rating": "x", "sets": [1]}}) == {
        "rating": 1000,
        "played": 0,
        "sets": [],
        "pending": None,
    }


def test_two_devices_keep_the_sets_of_both():
    phone, desktop = {}, {}
    for profile in (phone, desktop):
        play(profile, "A", True)
    play(phone, "B", True)
    play(phone, "C", True)
    play(desktop, "D", False)
    merged = draft_rating.merge(phone["draft_rating"], desktop["draft_rating"])
    assert merged["played"] == 4
    assert merged["rating"] == phone["draft_rating"]["rating"] + (
        desktop["draft_rating"]["sets"][-1]["change"]
    )
    again = draft_rating.merge(merged, desktop["draft_rating"])
    assert again == merged


def test_a_room_that_hands_back_an_old_profile_keeps_the_rating():
    current = {}
    play(current, "A", True)
    merged = storage.merge_room_profile({"wins": 1}, current)
    assert merged["draft_rating"]["rating"] == 1016
