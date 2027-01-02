"""Relics in Draft Duels (online draft loop, 2026-11-13).

The rooms Worker offers relics from eligible() (exported to multiplayer/cloudflare/draft-relics.json by
tools/generate_collector_catalog.py). Both clients build the duel's relic scripts with duel_setup() from the same
room data, so their engines stay identical. The rules follow the Tag final duel (tag_campaign.prepare_finale). sandbox.py (Free Duels) reuses eligible(), _base() and
duel_setup()."""

import json
import random

import approved_relics as ar
import campaign as g
import content
import game_path
import passives
import relic_fusions
import variant_relics

# Opening-hand relics act through the draw count, not the script, so the script test below misses them.
OPENING = ("rulebook",)


OPENING_HAND = 5  # cards in a normal opening hand


def _base(character):
    """A bare run for a duelist (unknown ids fall back to duelist 0) with no relics or curses, for building duel scripts."""
    try:
        run = g.new_run(int(character))
    except Exception:
        run = g.new_run(0)
    run.update(
        artifacts=[],
        curses=[],
        loop=0,
        first_player=0,
        mirror_copy=None,
        challenge_level=0,
    )
    return run


# Relics whose effect, or whose upside, happens outside the duel (user, 2026-11-16): coins, healing between duels, shop
# prices and stock, deck-building rules, run curses. In a Draft match they would do nothing, or only their downside.
# Premature Triumph and Blind Fortune pick who goes first, which the Draft room decides itself.
NOT_IN_DUEL = frozenset(
    {
        "machine_foundry",  # Fusion Dividend: coins per Fusion Summon
        "cursed_loaded_purse",  # coins after a win (opponent +4000 LP)
        "cursed_glass_treasury",  # more victory coins, no LP recovery between duels
        "cursed_wounded_merchant",  # shop discount (-1000 starting LP)
        "cursed_rusted_compass",  # shop relic stock and prices
        "cursed_cursed_refund",  # booster refunds and single prices
        "cursed_collectors_burden",  # reward cards and deck minimum
        "cursed_golden_grave",  # coins per monster in the GY (-400 DEF)
        "cursed_blind_fortune",  # coins after a win, always go second
        "cursed_premature_triumph",  # always go first (1 fewer opening card)
        "cursed_black_market_seal",  # shop prices
        "cursed_singleton_pact",  # deck-building rules
        "cursed_blood_toll",  # pay the shop with LP
        "cursed_cursed_restock",  # shop rerolls
        "protection_charm",  # disables run curses; Draft has none
        "cursed_set_it_up",  # a card chosen in the campaign (relics_dec9b)
        "cursed_speed_duelist",  # victory coins
        "x_ray_glasses",  # shop packs (relics_dec24)
        "cursed_mystery_party",  # shop packs (relics_dec24)
        "impossible_shuffle",  # deck-building rules (relics_dec24b)
        "doppelganger",  # card pool (relics_dec24b)
        "deal_with_the_devil",  # shop relics (relics_dec24b)
        "take_it_steady",  # victory coins (relics_dec24b)
        "gun",  # an instant win has no place in a PvP Draft (relics_dec24b)
        "cursed_spin_to_win",  # victory coins (relics_dec25)
        "cursed_deck_master",  # a card chosen in the campaign (relics_dec26)
        "cursed_millennium_puzzlebox",  # card pool copies, and the CPU would play a human's match (relics_dec26)
        "cursed_disposable_cards",  # shop prices and the card pool (relics_dec26)
        "reprint_order",  # the card pool's randomized cards (relics_dec27)
        "chimera_cards",  # shop packs (relics_dec27)
        "cursed_corrupted_ink",  # shop prices and packs (relics_dec27)
    }
)

# Relics left out of online PvP on purpose. Zombie's Bargain (+800 ATK, you cannot gain LP) made Draft matches
# unwinnable for the player facing it (Virus, Discord 2026-12-20; user: "will ban from that pool"). Solo runs keep it.
PVP_BANNED = frozenset({"cursed_zombies_bargain"})


# No shadow relics in Draft Duels (user, 2026-12-23): the Draft relic pool, its offers, the admin tool's relic list and
# every fusion that needs one leave them out. Shadow relics (cursed_* ids) are not curses; Draft has no curses at all.
# Solo runs keep them.
def shadow(key: str) -> bool:
    return key in ar.CURSED_IDS or key.startswith("cursed_")


def eligible(online=True, among=None):
    """Every relic that changes a duel: no shop/coin relics, removed relics or relics that ask for a campaign choice.
    `online` False is for Free Duels against the CPU (sandbox.py), which also offer the relics kept out of online matches.
    `among` narrows the check to these relics.
    Shadow relics were included from 2026-11-13 and are left out since 2026-12-23 (shadow); fused relics are not
    offered (user, 2026-11-15: they made matches unfair too fast)."""
    import re

    strip = lambda s: re.sub(r"-- SHADOW_RUN_AI .*", "", s)
    base = _base(0)
    plain = strip(passives.multiplayer_script(base, 1))
    keys = []
    for key, info in content.ART_INFO.items():
        if (
            (among is not None and key not in among)
            or key in ar.REMOVED
            or key in ar.CHOICE_RELICS
            or key in relic_fusions.KEYS
            or key in NOT_IN_DUEL
            or (online and (key in PVP_BANNED or shadow(key)))
            or info.get("tag") == "economy"
        ):
            continue
        if (
            key in OPENING
            or info.get("effect") == "opening"
            or strip(passives.multiplayer_script(dict(base, artifacts=[key]), 1))
            != plain
        ):
            keys.append(key)
    return keys


def fusions():
    """Relic sets that fuse in Draft Duels (2026-12-19), for the Worker's draft-fusions.json. Fused relics are still never
    offered (eligible), but a player who drafts every piece of a set gets its fused relic, as relic_fusions.fuse does in
    solo runs. Only sets whose fused relic changes the duel; relic_fusions.ORDER, NEEDED and REQUIRED come along so the
    Worker fuses in the same order with the same counts."""
    import re

    strip = lambda s: re.sub(r"-- SHADOW_RUN_AI .*", "", s)
    base = _base(0)
    plain = strip(passives.multiplayer_script(base, 1))
    rows = []
    for key in relic_fusions.ORDER:
        if key not in content.ART_INFO or key in ar.REMOVED or key in NOT_IN_DUEL:
            continue
        if (
            content.ART_INFO[key].get("effect") != "opening"
            and strip(passives.multiplayer_script(dict(base, artifacts=[key]), 1))
            == plain
        ):
            continue
        row = {"key": key, "pieces": list(relic_fusions.RECIPES[key])}
        # A set that needs a shadow relic can never fuse in Draft (shadow): it is left out.
        plain_pieces = [p for p in row["pieces"] if not shadow(p)]
        if (
            shadow(key)
            or any(shadow(p) for p in relic_fusions.REQUIRED.get(key, ()))
            or len(plain_pieces) < relic_fusions.NEEDED.get(key, len(row["pieces"]))
        ):
            continue
        if key in relic_fusions.NEEDED:
            row["needed"] = relic_fusions.NEEDED[key]
        if key in relic_fusions.REQUIRED:
            row["required"] = list(relic_fusions.REQUIRED[key])
        rows.append(row)
    return rows


# Rarity (user, 2026-11-15): offers stay random, but stronger relics come up less often. The tier follows the shop
# price; shadow relics cost nothing in the shop and count as Uncommon. archetype_relics.RARITY (relics rare by design)
# multiplies on top. No rarity label is shown to players.
# (shop price below which the tier applies, draw weight, name), cheapest first; dearer relics are VERY_RARE.
TIERS = ((95, 1.0, "Common"), (150, 0.6, "Uncommon"), (250, 0.3, "Rare"))
VERY_RARE = (0.1, "Very rare")


def tier(key: str):
    """(draw weight, name) of a relic's rarity tier; see TIERS."""
    price = content.ARTIFACTS[key][1]
    if key in ar.CURSED_IDS and not price:
        return TIERS[1][1:]
    return next((row[1:] for row in TIERS if price < row[0]), VERY_RARE)


def weight(key: str):
    """The relic's draw weight in the Worker's offers: its tier's weight times its archetype rarity."""
    import archetype_relics

    return round(tier(key)[0] * archetype_relics.RARITY.get(key, 1.0), 4)


def offers():
    """The Worker's draft-relics.json: each eligible relic with its draw weight."""
    return [{"key": key, "weight": weight(key)} for key in eligible()]


def mod_offers():
    """The relics mods add that a Draft room can offer: [key, draw weight, price], for the rooms Worker
    (multiplayer/cloudflare/draft-mods.mjs)."""
    import mod_hooks

    return [
        [key, weight(key), int(content.ARTIFACTS[key][1] or 0)]
        for key in eligible(among=mod_hooks.MOD_RELICS)
    ]


SHADOW_DATA = game_path.DATA / "onslaught-shadow-relics.json"


def _onslaught_lua(artifacts, clean):
    """Script lines for the relics a three-player duel changes: {key: lua}. `clean` lists those held without their
    drawback."""
    changes = json.loads(SHADOW_DATA.read_text(encoding="utf-8"))
    scripts = {}
    for key in artifacts:
        entry = changes.get(key, {})
        lua = entry.get("lua")
        if key in clean:
            lines = lua or passives.expanded_effect(
                content.ART_INFO[key]["effect"], 0, ""
            ).split("\n")
            lua = [line for i, line in enumerate(lines) if i not in entry["drop"]]
        if lua:
            scripts[key] = "\n".join(lua)
    return scripts


def _parasite_rule(owners, players):
    """Parasite Infestation in a duel of three or four: at the start, each copy goes into every opponent's Deck. A rule of the
    duel, not of its owner, who may be sitting out. `owners` lists the seat of each copy; seats 2 and 3
    start on the engine's benches, 4 and 6.
    """
    if not owners:
        return ""
    targets = ",".join(str(t) for o in owners for t in range(players) if t != o)
    shuffle = variant_relics.parasite_shuffle("side", "side")
    return f"""Debug.SetGlobalScope(true)
do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_DRAW)
local function shuffle(side) {shuffle} end
e:SetOperation(function(e) e:Reset() for _,seat in ipairs({{{targets}}}) do
 if seat>1 then Debug.SwapBench(1,seat*2) end shuffle(math.min(seat,1)) if seat>1 then Debug.SwapBench(1,seat*2) end end end)
Duel.RegisterEffect(e,0) end
Debug.SetGlobalScope(false)"""


# Relics that cost a card of the opening hand unless held without their drawback. Relic Mirror cannot copy them: the
# copy would bring the cost alone.
FEWER_CARD_RELICS = ("cursed_premature_triumph", "cursed_set_it_up")


def onslaught_setup(value):
    """value: relics, characters and decks per seat of a duel of three or four (in its dice order), and the duel seed.
    Returns each seat's script for the side it loads on: seats 0 and 1 on their own side, the others on side 1.
    """
    scripts = []
    parasites = []
    fewer = []
    players = len(value["decks"])
    no_clean = [[]] * players
    for seat in range(players):
        artifacts = [key for key in value["relics"][seat] if key in content.ART_INFO]
        others = [
            key
            for key in artifacts
            if key not in ("magic_mirror", "blank_relic", *FEWER_CARD_RELICS)
        ]
        mirror = (
            random.Random(f"{value['seed']}:{seat}").choice(others)
            if "magic_mirror" in artifacts and others
            else None
        )
        clean = (value.get("clean") or no_clean)[seat]
        deck = value["decks"][seat]
        cards = list(deck.get("main", [])) + list(deck.get("extra", []))
        run = _base(value["characters"][seat])
        run.update(
            artifacts=artifacts,
            mirror_copy=mirror,
            pool=cards,
            selected=list(range(len(cards))),
            relic_lua=_onslaught_lua(artifacts, clean),
        )
        copies = artifacts + ([mirror] if mirror else [])
        parasites += [seat] * copies.count("parasite_infestation")
        artifacts = [key for key in artifacts if key != "parasite_infestation"]
        run.update(artifacts=artifacts)
        fewer += [
            seat for key in artifacts if key in FEWER_CARD_RELICS and key not in clean
        ]
        side = min(seat, 1)
        scripts.append(passives.seat_script(run, side) if artifacts else "")
    # Seat 0's script loads first, before the duel starts, so it carries the start rule.
    scripts[0] = "\n".join(
        part for part in (scripts[0], _parasite_rule(parasites, players)) if part
    )
    return {"scripts": scripts, "fewer": fewer}


def duel_setup(value):
    """value: relics, characters and decks ({main, extra}) per engine player (0 goes first), and the duel seed.
    Returns the passives script and both opening-hand sizes."""
    scripts = []
    draws = []
    sides = []
    for side in (0, 1):
        artifacts = [key for key in value["relics"][side] if key in content.ART_INFO]
        others = [
            key for key in artifacts if key not in ("magic_mirror", "blank_relic")
        ]
        mirror = (
            random.Random(f"{value['seed']}:{side}").choice(others)
            if "magic_mirror" in artifacts and others
            else None
        )
        info = [content.ART_INFO[key] for key in artifacts if key != "magic_mirror"] + (
            [content.ART_INFO[mirror]] if mirror else []
        )
        sides.append((artifacts, mirror, info))
    # Broke Man's Rulebook: "Both players open with 1 card", whichever human owns it, as in the campaign (Nori, Discord 2026-11-21).
    rulebook = any(
        relic["effect"] == "rulebook" for _, _, info in sides for relic in info
    )
    for side, (artifacts, mirror, info) in enumerate(sides):
        opening = (
            1
            if rulebook
            else OPENING_HAND
            + sum(relic["amount"] for relic in info if relic["effect"] == "opening")
        )
        draws.append(
            ar.opening({"artifacts": artifacts, "mirror_copy": mirror}, opening)
        )
        deck = value["decks"][side]
        cards = list(deck.get("main", [])) + list(deck.get("extra", []))
        run = _base(value["characters"][side])
        # Ominous Clock counts the turns of this Draft's earlier duels (value['clock'], draft-ui.js; Discord Dec 10, Heartless).
        clock = list(value.get("clock") or [])
        run.update(
            artifacts=artifacts,
            mirror_copy=mirror,
            pool=cards,
            selected=list(range(len(cards))),
            clock_turns=max(0, int((clock[side] if side < len(clock) else 0) or 0)),
        )
        scripts.append(passives.multiplayer_script(run, side) if artifacts else "")
    # Every Draft duel gets the mixed seed (engine.js expandedSeed), relics or not (2026-11-23): without the marker the
    # core is seeded [seed,17,71,31] and its first dice rolls and coin tosses came out the same in every duel.
    return {
        "passives": "\n".join(
            ["-- SHADOW_RUN_RNG 2"] + [script for script in scripts if script]
        ),
        "draw": draws[0],
        "enemyDraw": draws[1],
    }
