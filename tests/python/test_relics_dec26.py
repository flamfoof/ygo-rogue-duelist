"""The wish shadow relics picked on 2026-12-26 (game/relics/relics_dec26.py): who is offered them, the Deck Master pick and
its coin penalty, Millennium Puzzlebox's copies, Disposable Cards' prices and card losses, and the Lua each one writes.
The duel rules run in the real core in tests/js/relics_dec26.test.mjs.
"""

import random

import approved_relics as ar
import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import cursed_relics
import draft_relics
import passives
import pytest
import relics_dec9b
import relics_dec26 as dec26
from content import CHARACTERS

DECK_SIZE = 40
RYOU_BAKURA, COPYCAT, DUELING_ENGINE = 36, 37, 38


@pytest.fixture
def run(tmp_path, monkeypatch):
    monkeypatch.setattr(g, "RUNTIME", tmp_path / "runtime")
    (tmp_path / "runtime").mkdir()
    r = g.new_run(0)
    monsters = [
        c["id"] for c in g.CARDS if c["data"]["type"] & 1 and not g.is_extra(c["id"])
    ]
    r["pool"] = monsters[:DECK_SIZE]
    r["selected"] = list(range(DECK_SIZE))
    r["stage"] = "shop"
    return r


def take(run, key):
    """Take `key` from a shadow relic offer, as the shop does."""
    run["cursed_offer"] = dict(options=[key])
    cursed_relics.choose(run, key, random.Random(1))


def test_the_nine_shadow_relics_are_offered():
    for key in dec26.CURSED_KEYS:
        assert key in ar.CURSED_IDS
        assert key in cursed_relics.approved()
        assert key in ar.CURSED_PARTS
    assert [r[0] for r in dec26.CURSED] == list(range(84, 93))
    for key in dec26.NOT_IN_DUEL:
        assert key in draft_relics.NOT_IN_DUEL


@pytest.mark.parametrize("character", [RYOU_BAKURA, COPYCAT, DUELING_ENGINE])
def test_puzzlebox_skips_bakura_copycat_and_the_engine(character):
    assert CHARACTERS[character]["name"] in ("Ryou Bakura", "Copycat", "Dueling Engine")
    for variant in (0, 1):
        assert not dec26.eligible(
            dict(character=character, variant=variant), dec26.PUZZLEBOX
        )
    assert dec26.eligible(dict(character=0), dec26.PUZZLEBOX)


def test_puzzlebox_adds_one_copy_of_the_character_pack(run):
    before = list(run["pool"])
    take(run, dec26.PUZZLEBOX)
    pack = dec26.puzzlebox_cards(run)
    assert pack and len(pack) == len(set(pack))
    assert run["pool"] == before + pack
    assert dec26.autopilot(run)


def test_deck_master_is_picked_from_the_deck_monsters(run):
    take(run, dec26.DECK_MASTER)
    choice = relics_dec9b.pending_choice(run)
    assert choice["kind"] == "deck_master"
    assert set(choice["cards"]) <= set(run["pool"])
    with pytest.raises(ValueError):
        dec26.choose_deck_master(run, -5)
    relics_dec9b.choose(run, dict(kind="deck_master", card=choice["cards"][3]))
    assert run["deck_master"] == choice["cards"][3]
    assert relics_dec9b.pending_choice(run) is None
    lua = passives.script(run)
    assert f"c:IsCode({choice['cards'][3]})" in lua and "DECK_MASTER_CODE" not in lua


def test_deck_master_penalty_comes_off_the_rewards_only():
    left = [dict(kind="relic_used", relic=dec26.DECK_MASTER_LEFT)]
    run = dict(deck_master=1234, gold=999)
    tally = {"Victory": 400, "Fast win": 220}
    dec26.penalty(run, tally, left)
    assert tally[dec26.DECK_MASTER_LINE] == -dec26.DECK_MASTER_PENALTY
    small = {"Victory": 180}
    dec26.penalty(run, small, left)
    assert sum(small.values()) == 0  # never below 0
    kept = {"Victory": 300}
    dec26.penalty(run, kept, [])
    assert dec26.DECK_MASTER_LINE not in kept
    assert run["gold"] == 999


def test_disposable_cards_prices_and_losses(run):
    assert ar.price(run, "single", 80) > 1
    take(run, dec26.DISPOSABLE)
    assert ar.price(run, "single", 80) == 1
    assert ar.price(run, "pack", 300) == 1
    card = run["pool"][0]
    events = [dict(kind="summon", card=card)] * 20 + [dict(kind="draw", card=card)]
    size = len(run["pool"])
    dec26.after_duel(run, events, random.Random(3))
    assert 0 < len(run["disposed_cards"]) <= 20
    assert len(run["pool"]) == size - len(run["disposed_cards"])


def test_disposable_cards_takes_the_deck_copy_first():
    from mod_events import _remove_card

    run = {"pool": [1, 2, 1], "selected": [0, 1]}
    assert _remove_card(run, 1, deck_first=True)
    assert run == {"pool": [2, 1], "selected": [0]}
    assert _remove_card(run, 1, deck_first=True)  # only a spare copy is left
    assert run == {"pool": [2], "selected": [0]}


def test_disposable_cards_skips_cards_not_in_the_pool(run):
    take(run, dec26.DISPOSABLE)
    size = len(run["pool"])
    dec26.after_duel(run, [dict(kind="activate", card=99999999)] * 5, random.Random(1))
    assert len(run["pool"]) == size and "disposed_cards" not in run


def test_lich_banish_comes_after_the_miller_curse(run):
    run["artifacts"].append("cursed_lichs_mastery")
    run.setdefault("curses", []).append("miller")
    lua = passives.script(run)
    assert lua.index("Duel.DiscardDeck") < lua.index(
        "math.floor(Duel.GetFieldGroupCount(0,LOCATION_DECK,0)/2)"
    )


def test_naughty_or_nice_writes_its_stinkers(run):
    run["artifacts"].append("cursed_naughty_or_nice")
    lua = passives.script(run)
    assert "NAUGHTY_CODES" not in lua and "Duel.TossCoin(0,1)" in lua


@pytest.mark.parametrize("key", sorted(dec26.CURSED_KEYS))
def test_every_relic_writes_lua_or_none(key):
    lua = dec26.effect("approved_" + key[7:])
    assert lua is not None
    assert (lua == "") == (key in dec26.NOT_IN_DUEL and key != dec26.DECK_MASTER)


def test_puzzlebox_copies_come_once_however_it_was_gained(run):
    import debug_codes

    before = len(run["pool"])
    debug_codes.give_relic(run, dec26.PUZZLEBOX)
    given = len(run["pool"]) - before
    assert given == len(dec26.puzzlebox_cards(run))
    dec26.settle(run)
    assert len(run["pool"]) - before == given
