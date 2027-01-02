"""The user's second set of relic picks of 2026-12-24 (game/relics/relics_dec24b.py): shop, deck and reward rules. Their duel
rules run in the real core in tests/js/relics_dec24b.test.mjs."""

import random

import approved_relics as ar
import archetype_relics
import campaign as g
import campaign_expansion  # noqa: F401  (adds new_run and the run rules to campaign)
import content
import draft_relics
import mod_deck_rules
import payment
import pytest
import relic_fusions
import relics_dec24b


@pytest.fixture
def run():
    r = g.new_run(0)
    r["stage"] = "shop"
    return r


def test_the_new_relics_their_prices_and_recipes():
    prices = {key: price for key, _, price, *_ in relics_dec24b.ROWS}
    assert prices["impossible_shuffle"] == 60
    assert prices["doppelganger"] == 90
    assert prices["take_it_steady"] == 150
    for key in relics_dec24b.KEYS | relics_dec24b.FUSED_KEYS:
        assert key in content.ARTIFACTS
    assert set(relic_fusions.RECIPES["the_weak_united"]) == set(relics_dec24b.WEAK_KEYS)
    assert set(relic_fusions.RECIPES["super_metamorphosis"]) == {
        "rapid_morph",
        "instant_morph",
    }
    assert archetype_relics.RARITY["gun"] == 0.5
    for key in relics_dec24b.NOT_IN_DUEL:
        assert key in draft_relics.NOT_IN_DUEL


def test_impossible_shuffle_allows_500_cards(run):
    assert mod_deck_rules.main_max(run) == 60
    run["artifacts"].append("impossible_shuffle")
    assert mod_deck_rules.main_max(run) == relics_dec24b.DECK_LIMIT


def test_doppelganger_copies_5_deck_cards(run):
    run["selected"] = list(range(len(run["pool"])))
    deck = set(g.deck(run))
    given = g.acquire_relic(run, "doppelganger", random.Random(1))
    copies = [cid for cid in given if cid in deck]
    # The client shows the copies once (showCopiedCards in mobile.js), until the next Duel starts.
    assert run[relics_dec24b.COPIED_CARDS] == copies
    assert len(set(copies)) == relics_dec24b.DOPPELGANGER_CARDS
    # Used up like Card Picker, so it cannot be sold afterwards (Sigma on Discord; user, 2026-12-31).
    assert "doppelganger" not in run["artifacts"]


def test_doppelganger_copies_the_previous_duels_deck(run):
    # Sigma (Discord, 2026-12-25): emptying the Deck down to 5 cards before buying it chose the copies.
    run["selected"] = list(range(len(run["pool"])))
    played = set(g.deck(run))
    relics_dec24b.remember_duel_deck(run)
    run["selected"] = run["selected"][:5]
    given = relics_dec24b.acquired(run, "doppelganger", random.Random(2))
    assert len(given) == relics_dec24b.DOPPELGANGER_CARDS
    assert set(given) <= played


def test_take_it_steady_waits_for_100_slow_duel_coins(run):
    assert not campaign_expansion.shop_relic_eligible(run, "take_it_steady")
    tally = {"Victory": 30, "Slow duel": -60}
    relics_dec24b.slow_penalty(run, tally)
    relics_dec24b.slow_penalty(run, dict(tally))
    assert run["slow_duel_lost"] == 120
    assert campaign_expansion.shop_relic_eligible(run, "take_it_steady")
    assert relics_dec24b.weight("take_it_steady", run) == 120 / 100
    run["artifacts"].append("take_it_steady")
    relics_dec24b.slow_penalty(run, tally)
    assert "Slow duel" not in tally and run["slow_duel_lost"] == 120


def test_deal_with_the_devil_stocks_shadow_relics_at_doubling_prices(run):
    run["artifacts"].append("deal_with_the_devil")
    run["gold"] = 10_000
    rng = random.Random(5)
    devil = []
    for _ in range(400):  # the run itself is random: some sell few relics
        g.restock(run, rng)
        devil = [i for i, x in enumerate(run["shop"]) if x.get("devil")]
        if len(devil) >= 2:
            break
    assert len(devil) >= 2
    first, second = devil[:2]
    assert run["shop"][first]["id"].startswith("cursed_")
    assert run["shop"][first]["price"] == relics_dec24b.DEVIL_FIRST_PRICE
    with pytest.raises(ValueError):
        g.buy_many(run, [first, second], rng)
    key = run["shop"][first]["id"]
    g.buy(run, first, rng)
    assert key in run["artifacts"] and key in run["cursed_artifacts"]
    assert run["shop"][second]["price"] == 2 * relics_dec24b.DEVIL_FIRST_PRICE


def test_deal_with_the_devil_relic_costs_the_shown_price(run):
    """Pluver (Discord Dec 24b): the price doubled before it was paid, so 99k coins could not buy an 81,920 relic."""
    price = 2 * relics_dec24b.DEVIL_FIRST_PRICE
    key = "cursed_brittle_armor"
    run["artifacts"].append("deal_with_the_devil")
    run.update(devil_bought=1, gold=price)
    run["shop"] = [dict(kind="artifact", id=key, price=price, sold=False, devil=True)]
    g.buy(run, 0, random.Random(1))
    assert run["gold"] == 0 and run["devil_bought"] == 2
    assert key in run["cursed_artifacts"]


def _stock_blood_toll(run, price):
    """A shop with Blood Toll at `price` coins and a 30-coin relic; the run starts with 8000 LP."""
    run["artifacts"].append("deal_with_the_devil")
    run["lp"] = 8000
    run["shop"] = [
        dict(kind="artifact", id=payment.KEY, price=price, sold=False, devil=True),
        dict(kind="artifact", id="dragon", price=30, sold=False),
    ]


def test_blood_toll_itself_costs_coins(run):
    """Schokifresse (GitHub PR 26): the relic was added before the payment, which then took 10 LP per coin."""
    _stock_blood_toll(run, price=160)
    run["gold"] = 165
    g.buy(run, 0, random.Random(1))
    assert (run["gold"], run["lp"]) == (5, 8000)
    # LP payment starts with the next purchase.
    g.buy(run, 1, random.Random(1))
    assert (run["gold"], run["lp"]) == (5, 8000 - 30 * payment.LP_PER_COIN)


def test_blood_toll_can_be_bought_with_few_lp(run):
    """The refused LP payment left the relic in the run and the item for sale."""
    _stock_blood_toll(run, price=160)
    run.update(gold=160, lp=500)
    g.buy(run, 0, random.Random(1))
    assert (run["gold"], run["lp"]) == (0, 500)
    assert run["shop"][0]["sold"] and payment.KEY in run["artifacts"]


def test_a_cart_with_blood_toll_is_paid_in_coins(run):
    _stock_blood_toll(run, price=10)
    run["gold"] = 40
    g.buy_many(run, [0, 1], random.Random(1))
    assert (run["gold"], run["lp"]) == (0, 8000)


def test_blood_toll_needs_enough_coins(run):
    _stock_blood_toll(run, price=160)
    run["gold"] = 100
    with pytest.raises(ValueError, match="Not enough coins"):
        g.buy(run, 0, random.Random(1))
    assert payment.KEY not in run["artifacts"] and run["gold"] == 100


def test_a_locked_shadow_relic_stays_through_rerolls(run):
    """OGMagikarps (Discord, 2026-12-26): the lock was dropped at the next stock."""
    run["artifacts"].append("deal_with_the_devil")
    key = "cursed_brittle_armor"
    run["relic_locks"] = [key]
    for seed in range(5):
        g.restock(run, random.Random(seed))
        offers = [x for x in run["shop"] if x["id"] == key]
        assert len(offers) == 1 and offers[0]["devil"]
        assert offers[0]["price"] == relics_dec24b.devil_price(run)
        assert run["relic_locks"] == [key]
        relics = [x for x in run["shop"] if x["kind"] == "artifact"]
        assert len({x["id"] for x in relics}) == len(relics) == 3


@pytest.mark.parametrize(
    "relics, lp", [(["gun", "phoenix_rebirth"], 1000), (["gun"], 1)]
)
def test_a_win_effect_at_0_lp_is_a_win(run, relics, lp):
    """Shadox (Discord, 2026-12-26): Gun won the Duel at 0 LP before Phoenix Feather's save, and the run was lost."""
    run["artifacts"].extend(relics)
    rng = random.Random(1)
    run["selected"] = list(range(len(run["pool"])))
    run["opponent"] = run["routes"][0]
    g.prepare_duel(run, rng)
    result = dict(protocol=1, id=run["duel"]["id"], winner=0, lp=0, events=[], reason=1)
    g.finish_duel(run, result, rng)
    assert run["stage"] != "gameover"
    assert run["lp"] >= lp
    assert "phoenix_rebirth" not in run["artifacts"]


def test_relic_picker_is_not_sold_with_no_relic_left_to_pick(run):
    """ItsCastle (itch, Dec 24): it took the coins and offered nothing."""
    assert campaign_expansion.shop_relic_eligible(run, "relic_picker")
    run["artifacts"] = [key for key in content.ARTIFACTS if key != "relic_picker"]
    assert not campaign_expansion.shop_relic_eligible(run, "relic_picker")


def test_deal_with_the_devil_price_stops_at_the_cap(run):
    prices = []
    for bought in (0, 16, 17, 18, 60, 10_000):
        run["devil_bought"] = bought
        prices.append(relics_dec24b.devil_price(run))
    assert prices[:2] == [10, 655_360]
    assert prices[2:] == [relics_dec24b.DEVIL_MAX_PRICE] * 4
    assert relics_dec24b.DEVIL_MAX_PRICE == 900_000


def test_deal_with_the_devil_is_not_offered_in_tag(run):
    assert campaign_expansion.shop_relic_eligible(run, "deal_with_the_devil")
    run["history_mode"] = "tag"
    assert not campaign_expansion.shop_relic_eligible(run, "deal_with_the_devil")


def test_every_small_fusion_names_its_materials():
    small = [c for c in g.CARDS if relics_dec24b.is_small_fusion(c)]
    table = relics_dec24b.material_table()
    assert small and all(f"[{c['id']}]=" in table for c in small)


def test_the_weak_relics_follow_the_decks_weak_monsters():
    import relic_affinity

    mokey = g.BY_NAME["Mokey Mokey"]
    assert "weak_atk" in relic_affinity.card_tags(mokey)
    assert "weak_atk" not in relic_affinity.card_tags(
        g.BY_NAME["Blue-Eyes White Dragon"]
    )
    for key in relics_dec24b.WEAK_KEYS:
        assert relic_affinity.RULES[key][0] == ("weak_atk",)


def test_every_relic_is_on_a_loadout_list():
    import json

    import game_path

    lists = json.loads((game_path.DATA / "loadout-relics.json").read_text("utf8"))
    listed = {key for k, v in lists.items() if k != "_note" for key in v}
    assert relics_dec24b.KEYS <= listed


def test_gun_wins_with_its_own_reason():
    lua = relics_dec24b.gun()
    assert f'Duel.Win(0,{relics_dec24b.GUN_WIN_REASON},"gun")' in lua
    assert ar.has({"artifacts": ["gun"]}, "gun")
