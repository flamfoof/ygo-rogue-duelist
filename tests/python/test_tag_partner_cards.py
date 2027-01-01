"""Tag: the deck editor shows the teammate's cards and lets a player request them before a trade starts (CaptDarkMatter on
Discord, 2026-12-30). Requests stay on their cards while the teammate's pool changes, and cards still move only when both
players press Send."""

import json

import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import content
import pytest
import storage
from tag_campaign import TagCampaign

YUGI, KAIBA = 0, 1
HOST, GUEST = 0, 1
WIN = 0


def new_tag(characters=(YUGI, KAIBA)):
    profile = dict(storage.profile(), unlocked=list(range(len(content.CHARACTERS))))
    return TagCampaign(list(characters), [profile, dict(profile)], seed=7)


def after_first_duel(characters=(YUGI, KAIBA)):
    """A Tag run in the shop after its first duel."""
    tag = new_tag(characters)
    for seat, run in enumerate(tag.players):
        run["opponent"] = run["routes"][seat]
        if not content.fixed_deck(run):
            g.auto_deck(run)
    tag.prepare()
    tag.finish(WIN, tag.duel["lp"], [], 0)
    return tag


def request(tag, seat, copies):
    tag.trade_command(seat, "trade-request", {"id": tag.trade["id"], "cards": copies})


def requested(tag, seat):
    return tag.view(seat)["trade"]["requested"]


def test_both_players_see_each_others_cards_outside_a_trade():
    tag = after_first_duel()
    for seat in (HOST, GUEST):
        trade = tag.view(seat)["trade"]
        assert trade["status"] == "idle"
        assert trade["partner"]["pool"] == tag.players[1 - seat]["pool"]


def test_no_teammate_cards_before_the_first_duel():
    tag = new_tag()
    assert "partner" not in tag.view(HOST)["trade"]
    with pytest.raises(ValueError):
        request(tag, HOST, [0])


def test_no_teammate_cards_next_to_a_fixed_deck():
    engine = next(i for i, c in enumerate(content.CHARACTERS) if c.get("engine_deck"))
    trade = after_first_duel((YUGI, engine)).view(HOST)["trade"]
    assert not trade["available"] and "partner" not in trade


def test_a_request_moves_nothing_and_reaches_the_trade_screen():
    tag = after_first_duel()
    pools = [run["pool"][:] for run in tag.players]
    request(tag, HOST, [4, 2])
    assert requested(tag, HOST) == [4, 2]
    assert tag.view(GUEST)["trade"]["requestedMine"] == [4, 2]
    assert [run["pool"] for run in tag.players] == pools
    for seat in (HOST, GUEST):
        tag.trade_command(seat, "trade-vote", {"id": tag.trade["id"], "ready": True})
    assert tag.trade["status"] == "select" and requested(tag, HOST) == [4, 2]


def test_cancelling_a_trade_keeps_the_requests():
    tag = after_first_duel()
    request(tag, GUEST, [1])
    for seat in (HOST, GUEST):
        tag.trade_command(seat, "trade-vote", {"id": tag.trade["id"], "ready": True})
    tag.trade_command(HOST, "trade-cancel", {"id": tag.trade["id"]})
    assert tag.trade["status"] == "idle" and requested(tag, GUEST) == [1]


def test_requests_follow_their_card_when_the_pool_changes():
    tag = after_first_duel()
    pool = tag.players[GUEST]["pool"]
    pool[:] = [10, 20, 30, 20, 40]
    request(tag, HOST, [1, 3, 4])
    pool.remove(10)  # every copy moves up by one
    assert sorted(requested(tag, HOST)) == [0, 2, 3]
    pool[3] = 50  # the 40 was swapped for another card (a reward reroll)
    assert sorted(requested(tag, HOST)) == [0, 2]


def test_saves_keep_requests_and_older_ones_still_load():
    tag = after_first_duel()
    request(tag, HOST, [3])
    saved = json.loads(json.dumps(tag.checkpoint()))
    assert requested(TagCampaign.restore(saved), HOST) == [3]
    saved["trade"]["requests"] = [[5], []]
    assert requested(TagCampaign.restore(saved), HOST) == [5]
    del saved["trade"]["requests"]
    assert requested(TagCampaign.restore(saved), HOST) == []


def test_an_older_save_made_after_the_cards_changed_hands_still_loads():
    tag = after_first_duel()
    trade_id = tag.trade["id"]
    for seat in (HOST, GUEST):
        tag.trade_command(seat, "trade-vote", {"id": trade_id, "ready": True})
    last = len(tag.players[GUEST]["pool"]) - 1
    tag.trade_command(GUEST, "trade-send", {"id": trade_id, "cards": [last]})
    tag.trade_command(HOST, "trade-send", {"id": trade_id, "cards": []})
    saved = json.loads(json.dumps(tag.checkpoint()))
    saved["trade"]["requests"] = [[last], []]
    restored = TagCampaign.restore(saved)
    assert restored.trade["status"] == "received"
    assert restored.requested_copies(HOST) == []


def test_a_request_names_copies_the_teammate_has():
    tag = after_first_duel()
    size = len(tag.players[GUEST]["pool"])
    for copies in ([size], [-1], [0, 0], ["0"], None):
        with pytest.raises(ValueError):
            request(tag, HOST, copies)
