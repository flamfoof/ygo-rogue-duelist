"""Deck themes raise relic weights (user, 2026-12-31): a Deck with one archetype reaches that archetype's target chance,
several archetypes share the offer, and Type themes aim higher while no archetype dominates the Deck.
"""

import random

import archetype_relics
import campaign as g
import pytest
import relic_affinity
import shop_rewards

DECK_SIZE = 20
SHOPS = 1500
SHOP_SLOTS = 3
AMAZONESS_SETCODE = 0x4
AMAZONESS_RELICS = {"amazoness_standard", "amazoness_hunters"}
ARCHFIEND_RELICS = {"archfiend_contract", "demonic_pact", "all_for_one_terrorking"}
TOLERANCE = 0.05


def monsters(test, count):
    """`count` Main Deck monster ids that pass `test`, repeated when there are fewer."""
    ids = [
        c["id"]
        for c in g.CARDS
        if c["data"]["type"] & 1 and not c["data"]["type"] & 0x40 and test(c)
    ]
    return (ids * count)[:count]


def named(word):
    return lambda c: word in c["name"]


def plain_type(race):
    """Monsters of one Type that belong to no archetype."""
    return lambda c: c["race"] == race and not c["data"].get("setcodes")


def run_with(ids):
    run = g.new_run(0, random.Random(1), 0)
    run.update(
        character=1,
        pool=ids,
        selected=list(range(len(ids))),
        artifacts=[],
        round=4,
        lp=8000,
    )
    return run


def offered(run, relics, favored=(), count=SHOP_SLOTS, weighted_taken=0):
    """The share of shops that stock at least one of `relics`."""
    pool = g.shop_relic_pool(run)
    rng = random.Random(3)
    hits = 0
    for _ in range(SHOPS):
        stock = archetype_relics.shop_sample(
            pool,
            count,
            run,
            rng,
            favored,
            shop_rewards.CATEGORY_RELIC_BOOST,
            weighted_taken=weighted_taken,
        )
        assert len(stock) == len(set(stock)) == count
        hits += bool(relics & set(stock))
    return hits / SHOPS


def theme_target(run, relic):
    chances = relic_affinity.theme_chances(run).values()
    return max(chance for chance, members, _, _ in chances if relic in members)


def test_single_archetype_reaches_its_target():
    run = run_with(monsters(named("Amazoness"), DECK_SIZE))
    assert offered(run, AMAZONESS_RELICS) == pytest.approx(
        relic_affinity.THEME_TOP, abs=TOLERANCE
    )


def test_picked_category_reaches_its_lift():
    run = run_with(monsters(named("Amazoness"), DECK_SIZE))
    favored = shop_rewards.category_tiers("amazoness")
    chance = offered(run, AMAZONESS_RELICS, favored, count=2, weighted_taken=1)
    assert chance == pytest.approx(relic_affinity.THEME_CATEGORY, abs=TOLERANCE)


def test_two_archetypes_share_the_offer():
    half = DECK_SIZE // 2
    run = run_with(
        monsters(named("Amazoness"), half) + monsters(named("Archfiend"), half)
    )
    for relics in (AMAZONESS_RELICS, ARCHFIEND_RELICS):
        target = theme_target(run, sorted(relics)[0])
        assert offered(run, relics) < target


def test_type_bonus_fades_with_an_archetype():
    top = 1 + relic_affinity.THEME_TYPE_BONUS
    assert relic_affinity.type_theme_factor(0) == top
    assert 1 < relic_affinity.type_theme_factor(0.5) < top
    assert relic_affinity.type_theme_factor(1) == relic_affinity.type_theme_factor(2)
    assert relic_affinity.type_theme_factor(1) == 1


def test_type_deck_aims_higher_than_an_archetype_deck_of_that_type():
    warriors = run_with(monsters(plain_type("Warrior"), DECK_SIZE))
    amazons = run_with(monsters(named("Amazoness"), DECK_SIZE))
    assert theme_target(warriors, "blade") > relic_affinity.THEME_START
    assert theme_target(amazons, "blade") <= relic_affinity.THEME_START


def test_themes_still_act_when_guaranteed_relics_took_the_weighted_slots():
    """Tag: two guaranteed relics fill both weighted slots; the last slot still follows the Deck."""
    run = run_with(monsters(named("Amazoness"), DECK_SIZE))
    chance = offered(run, AMAZONESS_RELICS, count=1, weighted_taken=2)
    assert chance == pytest.approx(relic_affinity.THEME_TOP, abs=TOLERANCE)


def test_empty_offers():
    run = run_with(monsters(named("Amazoness"), DECK_SIZE))
    rng = random.Random(1)
    assert archetype_relics.shop_sample([], SHOP_SLOTS, run, rng) == []
    assert archetype_relics.shop_sample(["urn"], 0, run, rng) == []
    assert archetype_relics.sample(["urn"], SHOP_SLOTS, run, rng) == ["urn"]


def test_a_name_changer_pick_raises_its_archetype_relics():
    """Every monster counts for the picked archetype, so its relics come as often as in a Deck made of it."""
    plain = run_with(monsters(plain_type("Warrior"), DECK_SIZE))
    picked = dict(plain, name_changes=[AMAZONESS_SETCODE])
    before = offered(plain, AMAZONESS_RELICS)
    after = offered(picked, AMAZONESS_RELICS)
    assert before < TOLERANCE
    assert after == pytest.approx(
        relic_affinity.THEME_TOP, abs=3 * TOLERANCE
    ), f"{before} -> {after}"
