"""Campaign rules independent of Tk and the native EDOPro presentation.

The card tables (CARDS, BY_ID, BY_NAME) and deck helpers every other Python module imports as `campaign` (usually
`g`): deck validation, auto-deck building and the card identity used by copy limits. The run actions themselves are
installed here by campaign_expansion.install() when this module loads. Used by android/mobile_backend.py,
tag_campaign.py and the mod modules."""

from collections import Counter

import game_path
from game_types import Run

ROOT = game_path.ROOT
RUNTIME = ROOT / "runtime"
SAVE = ROOT / "saves/run.json"
# The card pool (data/era-cards.json) is loaded by campaign_expansion.install() at the end of this module.
CARDS = []
BY_ID = {}
BY_NAME = {}
# CHARACTERS, OPPONENTS, ARTIFACTS and the run actions (new_run, save, open_pack, opponent_deck,
# prepare_duel, finish_duel, restock, buy) are installed by campaign_expansion.install() below.


# CHARACTERS, OPPONENTS, ARTIFACTS and the run actions (new_run, save, open_pack, opponent_deck,
# prepare_duel, finish_duel, restock, buy) are installed by campaign_expansion.install() below.
# EDOPro card type bits (a card's data['type']).
TYPE_MONSTER = 0x1
# Types that keep a monster out of a starting deck: TYPE_FUSION 0x40, TYPE_RITUAL 0x80 and TYPE_SPSUMMON 0x2000000
# (monsters that need a Special Summon).
TYPE_FUSION = 0x40
NOT_STARTER_TYPES = 0x40 | 0x80 | 0x2000000
MAX_COPIES = 3  # the usual copy limit of one card name
# Largest Main and Extra Deck of a fixed player deck (legal_fixed_cards).
FIXED_MAIN_MAX = 60
FIXED_EXTRA_MAX = 15
# auto_score, about the ATK a card is worth: a starter counts its ATK (or DEF_SHARE of its DEF), a Spell or Trap
# SPELL_TRAP_SCORE, a monster that needs Tributes its ATK minus TRIBUTE_COST for each, and one that cannot be Normal
# Summoned its ATK minus SPECIAL_ONLY_COST. Every price tier above or below the usual one (single_prices.py) moves it by
# TIER_STEP. Extra Deck cards are never auto-picked.
EXTRA_DECK_SCORE = -10000
SPELL_TRAP_SCORE = 1500
DEF_SHARE = 0.6
TRIBUTE_COST = 900
SPECIAL_ONLY_COST = 3000
USUAL_TIER = 2
TIER_STEP = 250
# auto_order puts this share of the Main Deck's minimum in starters first, so the deck can always play a monster.
STARTER_SHARE = 0.4


def deck(run: Run):
    """The card ids of the chosen deck (run['selected'] holds indices into run['pool'])."""
    return [run["pool"][i] for i in run["selected"]]


# Fusion, Synchro, Xyz and Link Monsters go in the Extra Deck; every other card, a Pendulum Monster included, in the Main
# Deck (android/web/src/engine/extra-deck.js, the game's one rule; user, Dec 15). Ritual Monsters stay Main Deck cards: Thousand-Hand
# Rite moves them aside in the Duel only (relics_dec10_c.py).
EXTRA_DECK_TYPES = 0x40 | 0x2000 | 0x800000 | 0x4000000


def is_extra(cid: int):
    """Whether the card goes in the Extra Deck (checks only TYPE_FUSION)."""
    return bool(BY_ID[cid]["data"]["type"] & EXTRA_DECK_TYPES)


TYPE_MONSTER, TYPE_RITUAL = 0x1, 0x80


def ritual_set_aside(run: Run, cid: int):
    """Whether Thousand-Hand Rite puts this card in its Extra Deck for the Duel (a Ritual Monster), so it does not count
    toward the Main Deck minimum (user, 2026-12-27: an all-Ritual Deck with the five Exodia pieces drew Exodia at once).
    Keep in step with android/web/src/deck/deck-minimum.js ritualSetAside."""
    from approved_relics import copies

    kind = BY_ID[cid]["data"]["type"]
    ritual_monster = kind & TYPE_MONSTER and kind & TYPE_RITUAL
    return bool(ritual_monster) and copies(run, "thousand_hand_rite") > 0


def main_deck_count(run: Run, cards):
    """How many of these card IDs count as the Main Deck: not Extra Deck cards, nor Ritual Monsters set aside."""
    return sum(not is_extra(cid) and not ritual_set_aside(run, cid) for cid in cards)


def card_identity(cid: int):
    """Lower-cased name of the card, or of the card it is an alias of (alternate artwork shares its original's name)."""
    card = BY_ID[cid]
    return BY_ID.get(card["data"].get("alias", 0), card)["name"].casefold()


def print_identity(cid: int):
    """Which cards are the same printing for packs and card sources: alternate artworks share their name, but a card that
    is only treated as another (Harpie Lady 1/2/3 and Cyber Harpie Lady as "Harpie Lady") is its own card there (user,
    2026-11-30: Mai's pack never dropped Harpie Lady 1/2/3 because the pack merged them into Harpie Lady).
    """
    return BY_ID[cid]["name"].casefold()


def limit_identity(cid: int):
    """The name the three-copy limit counts: a card treated as another (Harpie Lady 1/2/3 and Cyber Harpie Lady as
    "Harpie Lady", A Legendary Ocean as "Umi", alternate artworks) shares that card's limit. The user undid separate
    Harpie limits on 2026-11-15."""
    return card_identity(cid)


def legal_fixed_cards(main, extra):
    """Apply shared-name limits to fixed player decks before presenting them."""
    counts = Counter()
    kept = [[], []]
    for zone, cards in enumerate((main, extra)):
        for cid in cards:
            identity = limit_identity(cid)
            if counts[identity] >= MAX_COPIES or len(kept[zone]) >= (
                FIXED_MAIN_MAX if zone == 0 else FIXED_EXTRA_MAX
            ):
                continue
            counts[identity] += 1
            kept[zone].append(cid)
    return kept


def validate(run: Run):
    """None if the run's deck is legal, else the sentence telling the player what is wrong."""
    cards = deck(run)
    main = main_deck_count(run, cards)
    extra = sum(is_extra(cid) for cid in cards)
    # Mods' deck rules (mod_deck_rules.py): the Main Deck maximum, Extra Deck size and a Forbidden/Limited list.
    import mod_deck_rules
    from approved_relics import minimum

    most, extra_most = mod_deck_rules.main_max(run), mod_deck_rules.extra_max(run)
    if main < minimum(run) or main > most:
        return f"Your main deck needs {minimum(run)} to {most} cards."
    if extra > extra_most and not (
        CHARACTERS[run["character"]].get("copycat") and run.get("encore_active")
    ):
        return f"Your Extra Deck can contain at most {extra_most} cards."
    from approved_relics import card_limit, copy_limit

    limit = copy_limit(run)
    if mod_deck_rules.current(run).get("limits"):
        counts = Counter(limit_identity(cid) for cid in cards)
        for cid in cards:
            most = card_limit(run, cid)
            if most is not None and counts[limit_identity(cid)] > most:
                name = BY_ID.get(BY_ID[cid]["data"].get("alias", 0), BY_ID[cid])["name"]
                return (
                    f"{name} is Forbidden: take it out of your Deck."
                    if most == 0
                    else f"You have {counts[limit_identity(cid)]} copies of {name}. You can use at most {most}."
                )
    if limit is not None:
        counts = Counter(limit_identity(cid) for cid in cards)
        over = next((cid for cid in cards if counts[limit_identity(cid)] > limit), None)
        # Name the card (Discord, 2026-11-15: four Fire Princess blocked a Tag lock-in and the message did not say which).
        if over is not None:
            return (
                f"You have {counts[limit_identity(over)]} copies of {BY_ID.get(BY_ID[over]['data'].get('alias', 0), BY_ID[over])['name']}. You can use at most three copies of a card."
                if limit == MAX_COPIES
                else (
                    "Singleton Pact: your Deck can contain only 1 copy of each card."
                    if "cursed_singleton_pact" in run.get("artifacts", [])
                    else f"You have {counts[limit_identity(over)]} copies of {BY_ID.get(BY_ID[over]['data'].get('alias', 0), BY_ID[over])['name']}. You can use at most {limit}."
                )
            )
    return None


def auto_deck(run: Run) -> None:
    """Fill run['selected'] with the best-scoring cards up to the Main Deck minimum, within the copy limits."""
    from content import fixed_deck

    if fixed_deck(run):
        return
    # Every signature card stays in the deck; they fill the first pool slots (the Deck Assembler variant has none).
    chosen, counts = (
        list(range(len(run["guaranteed"]))),
        Counter(limit_identity(cid) for cid in run["guaranteed"]),
    )
    options = range(len(chosen), len(run["pool"]))
    for i in auto_order(run, chosen, options):
        cid = run["pool"][i]
        limit = __import__("approved_relics").card_limit(run, cid)
        if (limit is None or counts[limit_identity(cid)] < limit) and not is_extra(cid):
            chosen.append(i)
            counts[limit_identity(cid)] += 1
        if main_deck_count(run, [run["pool"][j] for j in chosen]) >= __import__(
            "approved_relics"
        ).minimum(run):
            break
    run["selected"] = sorted(chosen)


def auto_score(run: Run, i):
    """What the card at pool index i is worth to an auto-built deck (the constants above)."""
    from single_prices import tier

    card = BY_ID[run["pool"][i]]
    if is_extra(card["id"]):
        return EXTRA_DECK_SCORE
    bonus = (tier(card["id"]) - USUAL_TIER) * TIER_STEP
    if not card["data"]["type"] & TYPE_MONSTER:
        return SPELL_TRAP_SCORE + bonus
    if normal_starter(card["id"]):
        return max(card["atk"], card["defense"] * DEF_SHARE) + bonus
    if (
        card["data"]["type"] & NOT_STARTER_TYPES
        or "cannot be normal summoned" in card.get("desc", "").lower()
    ):
        return card["atk"] - SPECIAL_ONLY_COST + bonus
    tributes = 1 if card["level"] <= 6 else 2
    return card["atk"] - TRIBUTE_COST * tributes + bonus


def needs_fusion_monster(cid: int) -> bool:
    """A Spell or Trap that is only good with a Fusion Monster: Polymerization, Fusion Sage, Metamorphosis..."""
    card = BY_ID[cid]
    if card["data"]["type"] & TYPE_MONSTER:
        return False
    text = f"{card['name']} {card.get('desc', '')}"
    return any(words in text for words in ("Polymerization", "Fusion Monster"))


def auto_order(run: Run, chosen, options):
    """The pool indices `options`, best first for a deck that already holds `chosen`: the strongest starters until the
    deck has its share of them, then everything by auto_score (Discord, Dec 25: a 400 ATK monster went in before any
    Spell or Trap). Fusion Spells come last while the deck has no Fusion Monster (Discord, Dec 28).
    """
    from approved_relics import minimum

    fusions = any(BY_ID[run["pool"][i]]["data"]["type"] & TYPE_FUSION for i in chosen)
    ranked = sorted(
        options,
        key=lambda i: (
            fusions or not needs_fusion_monster(run["pool"][i]),
            auto_score(run, i),
        ),
        reverse=True,
    )
    starters = [i for i in ranked if normal_starter(run["pool"][i])]
    held = sum(normal_starter(run["pool"][i]) for i in chosen)
    first = starters[: max(0, round(minimum(run) * STARTER_SHARE) - held)]
    taken = set(first)
    return first + [i for i in ranked if i not in taken]


# Auto-fill (user, 2026-11-23): the pool indices that bring the Main Deck up to its minimum, best first by auto_deck's
# score, keeping every card already chosen and the copy limit. The deck editor's arrow previews them, then adds them.
def fill_picks(run: Run):
    from approved_relics import card_limit, minimum
    from content import copies_deck, fixed_deck

    if fixed_deck(run) or copies_deck(run):
        return []
    chosen = set(run["selected"])
    counts = Counter(limit_identity(run["pool"][i]) for i in chosen)
    need = minimum(run) - main_deck_count(run, [run["pool"][i] for i in chosen])
    picks = []
    options = [i for i in range(len(run["pool"])) if i not in chosen]
    for i in auto_order(run, chosen, options):
        if need <= 0:
            break
        cid = run["pool"][i]
        limit = card_limit(run, cid)
        if (
            main_deck_count(run, [cid]) == 0
            or limit is not None
            and counts[limit_identity(cid)] >= limit
        ):
            continue
        picks.append(i)
        counts[limit_identity(cid)] += 1
        need -= 1
    return picks


def rewards(run: Run, events: list):
    """Coin and reward score for a finished duel's events (duel_rewards.score)."""
    from duel_rewards import score

    return score(run, events, BY_ID)


import sys

from campaign_expansion import install

install(sys.modules[__name__])


def normal_starter(cid: int):
    """Whether the card is a plain Normal-Summonable monster of level 1-4 (what a starting deck needs)."""
    card = BY_ID[cid]
    card_type = card["data"]["type"]
    return (
        bool(card_type & TYPE_MONSTER)
        and not bool(card_type & NOT_STARTER_TYPES)
        and 1 <= card["level"] <= 4
        and "cannot be normal summoned" not in card.get("desc", "").lower()
    )
