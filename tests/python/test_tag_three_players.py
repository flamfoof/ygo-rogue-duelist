"""Three-player Tag: a whole run with three bosses at once, the shop's three-way agreement, saves, and a seat the CPU plays."""

import json

import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import pytest
import approved_relics
import challenge_levels
import storage
import tag_enemy_relics
import tag_team
from tag_campaign import TagCampaign

YUGI, KAIBA, JOEY = 0, 1, 2
TEAM = [YUGI, KAIBA, JOEY]
SPARE_CARDS = 60  # enough different cards for the largest minimum deck a boss leaves
PACKS_IN_SHOP = 7


def new_team(level=0, seed=5):
    """A three-player run whose players have enough cards for a deck."""
    profile = storage.profile()
    profile["character_levels"] = {str(YUGI): 6}
    profile["unlocked"] = list(TEAM)
    tag = TagCampaign(TEAM, [profile] * 3, level=level, seed=seed)
    spare = [cid for cid in g.BY_ID if not g.is_extra(cid)][:SPARE_CARDS]
    for run in tag.players:
        run["pool"] += spare
    return tag


def send(tag, seat, action, value=None):
    """One player's command, as the room sends it."""
    request = dict(
        id=f"{tag.revision}:{seat}:{action}",
        revision=tag.revision,
        action=action,
        value=value,
    )
    return tag.command(seat, request)["result"]


def lock_in(tag, seats):
    """These players lock in on the first opponents nobody has taken."""
    for seat in seats:
        taken = tag.taken_opponents(seat)
        run = tag.players[seat]
        g.auto_deck(run)
        opponent = next(i for i in run["routes"] if i not in taken)
        send(tag, seat, "ready", dict(selected=run["selected"], opponent=opponent))


def win(tag):
    """The team wins the open duel, and answers what the shop asks before it can be left."""
    tag.finish(0, tag.shared["lp"], [])
    if tag.shared.get("cursed_offer"):
        send(tag, 0, "cursed-choose", tag.shared["cursed_offer"]["options"][0])


def test_a_run_of_nine_duels_with_three_bosses_each_time():
    tag = new_team()
    assert tag.shared["lp"] >= 12000
    curses = []
    for duel in range(1, 10):
        lock_in(tag, tag.seats)
        assert tag.phase == "duel"
        assert [len(team) for team in tag.duel["teams"]] == [3, 3]
        if duel % 3 == 0:
            curses.append(len(tag.shared["curses"]))
        # A reload in the middle of the run changes nothing.
        tag = TagCampaign.restore(tag.checkpoint())
        win(tag)
        if duel == 9:
            break
        packs = [item for item in tag.shared["shop"] if item["kind"] == "pack"]
        assert len(packs) == PACKS_IN_SHOP
        for seat in tag.seats:
            assert tag.phase == "shop"
            send(tag, seat, "shop-lock", dict(intent="next"))
        assert tag.phase == "draft"
    assert tag.phase == "complete"
    assert len(tag.beaten()) == 27
    # Up to 1 and 2 curses from each of the three bosses, never more than 6 together; repeats of a curse that does not
    # stack count once.
    assert 1 < curses[0] <= 3 and 3 < curses[1] <= 6 and 3 < curses[2] <= 6

    for seat in tag.seats:
        send(tag, seat, "loop-vote", True)
    assert (tag.phase, tag.shared["loop"]) == ("shop", 1)


def test_all_three_must_press_buy():
    tag = new_team()
    lock_in(tag, tag.seats)
    win(tag)
    tag.shared["gold"] = 500
    tag.sync()
    singles = [
        i for i, item in enumerate(tag.shared["shop"]) if item["kind"] == "single"
    ]
    for seat in tag.seats:
        send(tag, seat, "shop-cart", dict(items=[singles[seat]]))
    with pytest.raises(ValueError):
        send(tag, 2, "shop-cart", dict(items=[singles[0]]))
    before = [len(run["pool"]) for run in tag.players]
    buy = dict(intent="buy", cartRev=tag.shopping["cart_rev"])
    assert send(tag, 0, "shop-lock", buy)["kind"] == "locked"
    assert send(tag, 1, "shop-lock", buy)["kind"] == "locked"
    assert send(tag, 2, "shop-lock", buy)["kind"] == "buy"
    assert [len(run["pool"]) for run in tag.players] == [n + 1 for n in before]


def test_the_cpu_agrees_for_a_missing_player():
    tag = new_team(level=4)
    assert tag.shared["lp"] == tag_team.TRIO * 2000
    lock_in(tag, [0, 1])
    assert tag.phase == "draft"
    tag.set_cpu([2])
    assert tag.phase == "duel"
    win(tag)
    for seat in (0, 1):
        send(tag, seat, "shop-lock", dict(intent="next"))
    assert tag.phase == "draft"
    tag.set_cpu([])
    lock_in(tag, [0, 1])
    assert tag.phase == "draft"


def test_a_trio_run_stays_in_its_slot_and_a_duo_still_ends_with_its_final_duel():
    tag = new_team()
    lock_in(tag, tag.seats)
    win(tag)
    storage.write(storage.tag_slot_path(1), tag.checkpoint())
    assert [entry["run"] is not None for entry in storage.tag_slots()] == [
        True,
        False,
        False,
    ]
    assert storage.tag_slot_data(1)["phase"] == "shop"
    # Two players: a played final duel still empties the slot.
    duo = dict(tag.checkpoint(), players=tag.players[:2])
    assert storage.tag_run_over(duo)
    assert storage.tag_run_over(dict(tag.checkpoint(), phase="gameover"))


@pytest.mark.parametrize("level", [0, 6])
def test_three_bosses_show_and_apply_at_most_six_curses(level):
    tag = new_team(level=level)
    for duel in range(1, 10):
        for curses in (tag.players[0].get("route_curses") or {}).values():
            assert len(curses) <= tag_team.TRIO_BOSS_CURSES
        lock_in(tag, tag.seats)
        assert len(tag.shared["curses"]) <= tag_team.TRIO_CURSE_LIMIT, duel
        win(tag)
        if duel < 9:
            for seat in tag.seats:
                send(tag, seat, "shop-lock", dict(intent="next"))


def test_two_players_keep_every_curse():
    duo = dict(tag_players=None)
    assert tag_team.active_curses(duo, list("123456789")) == list("123456789")
    assert tag_team.boss_curses(duo, list("123")) == list("123")


def test_challenge_level_rules_name_the_raised_life_points():
    text = challenge_levels.level_description
    assert "12000 LP" in text(dict(tag_players=3), 1)
    assert "6000 LP" in text(dict(tag_players=3), 4)
    assert "8000 LP" in text(dict(tag_players=None), 1)
    assert "4000 LP" in text(dict(tag_players=None), 4)


def test_opponents_get_stronger_with_every_duel():
    tag = new_team(level=1)
    relics, life = [], []
    for duel in range(1, 10):
        lock_in(tag, tag.seats)
        drawn = tag.shared["opponent_relics"]
        assert len(set(drawn)) == len(drawn)
        assert set(drawn) <= set(tag_enemy_relics.pool())
        assert all(run["opponent_relics"] == drawn for run in tag.players)
        assert json.dumps(drawn)[1:-1] in tag.duel["passives"]
        relics.append(len(drawn))
        life.append(tag.duel["enemyLP"])
        win(tag)
        if duel < 9:
            for seat in tag.seats:
                send(tag, seat, "shop-lock", dict(intent="next"))
    # One more every second duel up to three; bosses (every third duel) always have three.
    assert relics == [0, 1, 3, 2, 2, 3, 3, 3, 3]
    purses = 4000 * approved_relics.copies(tag.shared, "cursed_loaded_purse")
    assert life[0] == 12000
    assert life[-1] - purses == 18400


def test_two_players_and_relicless_runs_meet_no_random_relics():
    run = dict(round=8, tag_players=3, challenge_level=0)
    assert tag_enemy_relics.count(run) == 3
    assert tag_enemy_relics.count(dict(run, tag_players=None)) == 0
    assert tag_enemy_relics.count(dict(run, challenge_level=-1)) == 0
    assert tag_team.enemy_life_points(dict(run, tag_players=None), 8000) == 8000


def test_the_lp_endless_adds_is_raised_for_three_too():
    tag = new_team(level=4)
    for duel in range(1, 10):
        lock_in(tag, tag.seats)
        win(tag)
        if duel < 9:
            for seat in tag.seats:
                send(tag, seat, "shop-lock", dict(intent="next"))
    for seat in tag.seats:
        send(tag, seat, "loop-vote", True)
    for seat in tag.seats:
        send(tag, seat, "shop-lock", dict(intent="next"))
    lock_in(tag, tag.seats)
    # (8000 LP + 2000 for the loop) and half again; the run's first duel adds nothing. The team may have been offered Loaded Purse, which adds 4000.
    purses = approved_relics.copies(tag.shared, "cursed_loaded_purse")
    assert tag.duel["enemyLP"] == 15000 + 4000 * purses
