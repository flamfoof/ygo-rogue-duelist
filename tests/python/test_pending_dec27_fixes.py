"""Pending input Dec 27: the user's calls on items 14-66, campaign side. Item 21: Tier 1 stall decks are never drawn
for duel 2; from duel 3 on they are drawn as before (at half weight)."""

import random

import campaign as g
import stall_weights

YUGI = 0
SEEDS = 150
DUEL_2_ROUND = 1
DUEL_3_ROUND = 2
TIER_1 = 1


def _tier_1_stall_drawn(round_number):
    """Every opponent drawn on that round's opponent screen across SEEDS runs that are Tier 1 stall decks."""
    drawn = set()
    for seed in range(SEEDS):
        run = g.new_run(YUGI)
        run["round"] = round_number
        g.routes(run, random.Random(seed))
        drawn |= {i for i in run["routes"] if (i, TIER_1) in stall_weights.STALL}
    return drawn


def test_no_tier_1_stall_deck_on_duel_2():
    assert _tier_1_stall_drawn(DUEL_2_ROUND) == set()


def test_tier_1_stall_decks_come_back_on_duel_3():
    assert _tier_1_stall_drawn(DUEL_3_ROUND)


def test_only_stall_decks_left_are_still_drawn():
    run = {"round": DUEL_2_ROUND}
    stall = sorted(i for i, t in stall_weights.STALL if t == TIER_1)[:2]
    original = stall_weights.tier
    stall_weights.tier = lambda run: TIER_1
    try:
        assert stall_weights.early_choices(run, stall) == stall
        assert stall_weights.early_choices(run, stall + [-1]) == [-1]
    finally:
        stall_weights.tier = original


# Item 44: three relic rulings, checked against the official ones and kept as they are (user, 2026-12-27: "follow
# official Yu-Gi-Oh! rulings"). These tests pin the Lua that gives each ruling.


def test_ashen_droll_stops_standby_adds_from_the_deck():
    """(a) Ashen Droll is Droll & Lock Bird's lock: no card is added from the Deck to the hand except by a draw, whatever
    adds it, so a relic's Standby Phase add waits (standby_hand only takes cards that IsAbleToHand).
    """
    import approved_relic_effects as effects

    lock = effects.ashen_droll(1)
    assert "EFFECT_CANNOT_TO_HAND" in lock and "LOCATION_DECK" in lock
    assert "c:IsAbleToHand()" in effects.standby_hand("true")


def test_necrovalley_throne_protects_from_effects_not_from_replacement():
    """(b) A Field Spell replaced by a newly activated one is destroyed by the game's rules, which no "cannot be
    destroyed" effect stops (Field Barrier needs its own "cannot activate" line for that), so the Throne does not stop it.
    """
    import relic_fusions

    throne = relic_fusions.effect("fused_necrovalley_throne")
    assert "EFFECT_INDESTRUCTABLE_EFFECT" in throne
    assert "EFFECT_CANNOT_ACTIVATE" not in throne


def test_scorching_strikes_converts_only_damage_left_after_prevention():
    """(c) "Battle damage your opponent would take" is 0 under Tornado Wall and other battle damage prevention, so there is
    nothing to inflict as effect damage (as Rainbow Life gains nothing from damage Waboku made 0).
    """
    import approved_relic_effects as effects

    strikes = effects.effect("approved_scorching_strikes")
    assert "Duel.GetBattleDamage(1)>0" in strikes


def test_relic_mirror_never_copies_solemn_relic():
    """Item 51b: Relic Mirror gives the opponent other relics, never Solemn Relic's negate (nor Royal Guard's)."""
    import passives

    owned = ["solemn_relic", "royal_guard", "ember", "tide"]
    for seed in range(20):
        run = g.new_run(YUGI)
        run.update(curses=["relic_mirror"], artifacts=list(owned), started_at=seed)
        copied = passives.mirror_relics(run)
        assert copied and not set(copied) & {"solemn_relic", "royal_guard"}


def test_ritual_monsters_set_aside_by_thousand_hand_rite_do_not_count_as_main_deck():
    """Item 51a: with Thousand-Hand Rite the Ritual Monsters wait in its Extra Deck, so the Main Deck minimum counts only
    the other cards (an all-Ritual Deck with the five Exodia pieces drew Exodia at once).
    """
    rituals = [
        c["id"]
        for c in g.CARDS
        if c["data"]["type"] & g.TYPE_MONSTER
        and c["data"]["type"] & g.TYPE_RITUAL
        and not g.is_extra(c["id"])
    ]
    others = [
        c["id"]
        for c in g.CARDS
        if not c["data"]["type"] & g.TYPE_RITUAL and not g.is_extra(c["id"])
    ]
    run = g.new_run(YUGI)
    minimum = __import__("approved_relics").minimum(run)
    run["pool"] = rituals[:minimum] + others[:5]
    run["selected"] = list(range(len(run["pool"])))
    assert g.validate(run) is None
    run["artifacts"].append("thousand_hand_rite")
    assert g.main_deck_count(run, g.deck(run)) == 5
    assert "main deck needs" in g.validate(run)
    run["pool"] += others[5:minimum]
    run["selected"] = list(range(len(run["pool"])))
    assert g.validate(run) is None


def test_tainted_goddess_button_names_the_relic_in_every_language():
    """Item 51d (flag 15714cda): Tainted Goddess Blessing's effect has its own system string, so its button on each
    monster reads "Activate: Tainted Goddess Blessing" (translated) instead of Maelstrom's plain "Activate".
    """
    import json
    import re
    from pathlib import Path

    import relics_dec9b

    root = Path(__file__).resolve().parents[2]
    desc = relics_dec9b.TAINTED_GODDESS_DESC
    label = "Activate: Tainted Goddess Blessing"
    assert f"SetDescription({desc})" in relics_dec9b.tainted_goddess()
    strings = json.loads(
        (root / "assets/data/randomizer/prompt-strings.json").read_text(encoding="utf8")
    )
    assert strings[str(desc)] == label
    usable = (root / "android/web/src/relics/relic-usable.js").read_text(
        encoding="utf8"
    )
    assert re.search(rf"TAINTED_GODDESS_DESC = {desc};", usable)
    for lang in (
        "ar",
        "de",
        "es",
        "fr",
        "id",
        "it",
        "ja",
        "ko",
        "pt",
        "tr",
        "zh",
        "zh-tw",
    ):
        table = json.loads(
            (root / f"assets/data/i18n/ui/{lang}.json").read_text(encoding="utf-8-sig")
        )
        assert table.get(label), lang


def _pull_chance(pack_id, name):
    """The chance that one pack of pack_id gives the card called name (0 if it cannot)."""
    from pack_odds import inspect_pack

    cid = g.BY_NAME[name]["id"]
    row = next((r for r in inspect_pack(pack_id, {}) if r["id"] == cid), None)
    return 0 if row is None or row.get("locked") else row["chance"]


def test_labyrinth_tank_and_dark_ruler_ha_des_join_their_duelists_packs():
    """Item 65: Labyrinth Tank can be pulled from the Paradox Brothers' pack, Dark Ruler Ha Des from Dartz's."""
    assert _pull_chance("DRAFT-PARADOX-BROTHERS", "Labyrinth Tank") > 0
    assert _pull_chance("DRAFT-DARTZ", "Dark Ruler Ha Des") > 0


def test_dark_magic_attack_joins_yami_yugis_pack():
    """User, 2026-12-29."""
    assert _pull_chance("DRAFT-YAMI-YUGI", "Dark Magic Attack") > 0


LOADOUTS_WITH_OWN_CARDS = {
    4: "Fiendish Engine",
    15: "Living Traps",
    16: "Power Grid",
    21: "Magnet Warriors",
    30: "Egyptian Gods",
}


def test_each_named_loadout_can_pull_its_own_cards_from_its_packs():
    """Item 66: every card these five loadouts list as theirs (character-variants.json pack_additions, which the game
    does not read) can be pulled from one of the packs the loadout opens (Egyptian Gods lacked Obelisk the Tormentor).
    """
    import character_variants
    import content

    for index, name in LOADOUTS_WITH_OWN_CARDS.items():
        loadout = content.CHARACTERS[index]["alternate"]
        assert loadout["name"] == name
        for card in character_variants.VARIANTS[str(index)]["pack_additions"]:
            assert any(
                _pull_chance(pack, card) > 0 for pack in set(loadout["starting_packs"])
            ), (name, card)
