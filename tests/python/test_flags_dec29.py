"""Discord and flag fixes of 2026-12-29: Set It Up only offers cards that can reach the hand, autocomplete fills the Main
Deck beside Thousand-Hand Rite, and randomized Equip Spells name the restriction their script keeps.
"""

import approved_relics
import campaign as g
import campaign_expansion  # noqa: F401  (adds the run rules to campaign)
import randomizer
import relics_dec9b

RITE = "thousand_hand_rite"
WIND_ONLY = {"k": "equip_only", "att": "WIND"}


def first(kind):
    """The first card of the pool that `kind` accepts."""
    return next(card["id"] for card in g.CARDS if kind(card))


def ritual_monster(card):
    return "Ritual" in card["type"] and card.get("level")


def test_set_it_up_leaves_out_cards_that_never_reach_the_hand():
    run = g.new_run(0)
    fusion = first(lambda card: g.is_extra(card["id"]))
    ritual = first(ritual_monster)
    assert not relics_dec9b.can_reach_hand(run, fusion)
    assert relics_dec9b.can_reach_hand(run, ritual)
    run["artifacts"].append(RITE)
    assert not relics_dec9b.can_reach_hand(run, ritual)


def test_autocomplete_does_not_count_rituals_set_aside():
    run = g.new_run(0)
    run["artifacts"].append(RITE)
    ritual = first(ritual_monster)
    monsters = [
        card["id"]
        for card in g.CARDS
        if g.normal_starter(card["id"]) and card["level"] <= 4
    ][:45]
    run["guaranteed"] = []
    run["pool"] = [ritual] + monsters
    run["selected"] = [0]
    chosen = [run["pool"][i] for i in run["selected"] + g.fill_picks(run)]
    assert g.main_deck_count(run, chosen) >= approved_relics.minimum(run)


def equip_card(desc):
    return {
        "slot": "s_equip",
        "name": "Test Blade",
        "desc": desc,
        "effects": [{"limits": []}, {"limits": [WIND_ONLY]}],
    }


def test_a_saved_equip_spell_names_its_restriction():
    card = equip_card("Equip only to a face-up monster. It gains 500 ATK.")
    randomizer.say_equip_only([card])
    assert randomizer.equip_only_line(card) in card["desc"]
    assert "a face-up monster." not in card["desc"]
    free = dict(equip_card("Equip only to a face-up monster."), effects=[])
    randomizer.say_equip_only([free])
    assert free["desc"] == "Equip only to a face-up monster."


def test_a_whole_hand_discard_is_no_cost_for_discarding_the_hand():
    assert randomizer.WHOLE_HAND_DISCARD.search("discard your hand, then add")
    assert randomizer.WHOLE_HAND_DISCARD.search("Discard your entire hand")
    assert not randomizer.WHOLE_HAND_DISCARD.search("discard 1 card from your hand")
