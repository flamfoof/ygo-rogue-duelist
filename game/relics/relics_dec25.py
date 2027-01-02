"""The 150K + Christmas poll's wish shadow relics the user picked on 2026-12-25 (sheets #1-30 of D:/Codex Exports/Survey/
150k-wish-relics), each reworked by the user:

- #15 You're Getting Triggered: every card and effect resolves twice, for both players.
- #20 Spin to Win: no coins from duel feats; a 3-reel slot machine after each won Duel instead (coins x multiplier + an effect).
- #22 Mass Confusion: during each End Phase every face-up monster changes control to a random player.
- #26 Kamikaze Attack: a monster that declares an attack is Tributed and burns the opponent for its ATK instead.

campaign_expansion calls the Spin to Win functions after a won Duel (roll_spin, pay_spin, apply_spin), when a Duel is set
up (opening_hands, starting_lp, start_duel) and in the shop (price_factor, free_reroll). Reel 3's curse joins run['curses']
for the next Duel, so every curse rule already applies it.
"""

import random

from game_types import Rng, Run

# Shadow relics (approved_relics.CURSED rows: number, key, name, text, illustration).
CURSED = [
    (
        80,
        "youre_getting_triggered",
        "You're Getting Triggered",
        "Each time a card or effect resolves, apply its effect twice in a row. Costs are paid only once, and the second application uses the same targets. This applies to both players' cards and effects. Relic effects that do not start a Chain are not affected.",
        "Double Spell",  # was Pot of Greed (user, 2026-12-26)
    ),
    (
        81,
        "spin_to_win",
        "Spin to Win",
        "You no longer gain coins from duel feats. Instead, after each Duel you win, spin a slot machine with 3 reels: gain Reel 1 × Reel 2 coins, then apply Reel 3's effect.",
        "7",
    ),
    (
        82,
        "mass_confusion",
        "Mass Confusion",
        "During each player's End Phase: Each face-up monster on the field changes control to a randomly chosen player (it can stay where it is).",
        "Creature Swap",
    ),
    (
        83,
        "kamikaze_attack",
        "Kamikaze Attack",
        "When a monster you control declares an attack: Tribute that monster, and if you do, inflict damage to your opponent equal to the ATK it had on the field. (This effect is mandatory.)",
        "Blast Held by a Tribute",
    ),
]
# How the shadow relic screen splits these into their upside and drawback (approved_relics.CURSED_PARTS).
CURSED_PARTS = {
    "cursed_youre_getting_triggered": (
        "Each time a card or effect you control resolves, apply its effect twice in a row (costs are paid only once). Relic effects that do not start a Chain are not affected.",
        "Your opponent's cards and effects are applied twice too.",
    ),
    "cursed_spin_to_win": (
        "After each Duel you win, spin a slot machine with 3 reels: gain Reel 1 × Reel 2 coins, then apply Reel 3's effect.",
        "You no longer gain coins from duel feats. The spin can also hurt you.",
    ),
    "cursed_mass_confusion": (
        "During each End Phase, each face-up monster on the field goes to a random player, so you can take your opponent's monsters.",
        "Your own monsters can go to your opponent too.",
    ),
    "cursed_kamikaze_attack": (
        "When a monster you control declares an attack: Inflict damage to your opponent equal to its ATK.",
        "That monster is Tributed instead of attacking (mandatory).",
    ),
}
CURSED_KEYS = frozenset("cursed_" + r[1] for r in CURSED)
SPIN = "cursed_spin_to_win"
# Spin to Win pays out of the campaign, so it does nothing in a Draft match (draft_relics.NOT_IN_DUEL).
NOT_IN_DUEL = (SPIN,)


# ---- duel scripts ------------------------------------------------------------------------------------------------------
# Each script registers once per Duel even when both duelists own the relic (Tag, or the opponent's copy): a second copy
# would apply effects four times or shuffle twice. The guard is a Lua global, shared by both players' scripts.
def _once(name: str, body: str) -> str:
    return f"if not {name} then {name}=true\n{body}\nend"


DOUBLE_SPELL = 24096228  # its card code


def twice_resolve() -> str:
    """You're Getting Triggered: as each chain link starts resolving, its operation becomes "operation, then operation
    again" (Duel.ChangeChainOperation). Costs and targets were chosen at activation, so they are not asked again; a
    target that left the field the first time is simply gone the second time. Tried in the engine 2026-12-25: Pot of
    Greed draws 4, Hinotama deals 1000, Mystical Space Typhoon and Monster Reborn still hit their single target.
    Some card scripts expect a state the first time changed (Bait Doll clears its own target when it activates the Trap),
    so the second time runs in pcall: it does what it still can, and a card script error there stays silent (relic
    stress sim, 2026-12-26).
    The activation of an Equip, Continuous or Field card resolves once: the core sends such a card to the GY when its
    operation was replaced, so every Equip Spell was lost (flag 3e9c329b, 2026-12-27). Its later effects still count.
    So does any other card that stays: Swords of Revealing Light, or a Trap that equips itself like Metalmorph, has
    EFFECT_REMAIN_FIELD while it resolves (12 flags, 2026-12-28).
    Double Spell clears its own target while it copies the Spell, so its target is chosen again for the second time (flag
    091d4180, 2026-12-27: a copied Pot of Greed drew 2).
    """
    return _once(
        "SR_TWICE_RESOLVE",
        f"""local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_CHAIN_SOLVING)
e:SetOperation(function(e,tp,eg,ep,ev,re) local op=re:GetOperation()
 local c=re:GetHandler()
 local stays=re:IsHasType(EFFECT_TYPE_ACTIVATE)
  and (c:IsType(TYPE_EQUIP|TYPE_CONTINUOUS|TYPE_FIELD) or c:IsHasEffect(EFFECT_REMAIN_FIELD))
 if not op or stays then return end --[[relic-hint]]
 local copied=c:IsCode({DOUBLE_SPELL}) and Duel.GetChainInfo(ev,CHAININFO_TARGET_CARDS):GetFirst()
 Duel.ChangeChainOperation(ev,function(...) op(...) Duel.BreakEffect()
  if copied then Duel.ClearTargetCard() Duel.SetTargetCard(copied) end
  pcall(op,...) end) end)
Duel.RegisterEffect(e,0)""",
    )


def control_shuffle() -> str:
    """Mass Confusion: at the start of each End Phase, each face-up monster goes to a random player (it may stay). A monster
    that cannot change control, or whose new side has no free Main Monster Zone, stays. Duel.GetLocationCount returns 2
    values, so it is read into a local first."""
    return _once(
        "SR_CONTROL_SHUFFLE",
        """local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_END)
e:SetOperation(function(e) local g=Duel.GetMatchingGroup(Card.IsFaceup,0,LOCATION_MZONE,LOCATION_MZONE,nil)
 if #g==0 then return end --[[relic-hint]]
 for c in aux.Next(g) do local p=Duel.GetRandomNumber(0,1)
  if c:IsLocation(LOCATION_MZONE) and c:IsFaceup() and c:GetControler()~=p and c:IsControlerCanBeChanged() then
   local free=Duel.GetLocationCount(p,LOCATION_MZONE)
   if free>0 then Duel.GetControl(c,p) end
  end
 end end)
Duel.RegisterEffect(e,0)""",
    )


def kamikaze() -> str:
    """Kamikaze Attack: when your monster declares an attack it is Tributed (by this effect) and, if it was, the opponent
    takes damage equal to its ATK on the field. The attacker is gone, so no battle happens. A monster that cannot be
    Tributed stays and attacks as usual. The damage call sits on its own line for the relic hint passives.py adds.
    """
    return """do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_ATTACK_ANNOUNCE)
e:SetCondition(function() local a=Duel.GetAttacker() return a and a:IsControler(0) end)
e:SetOperation(function() local a=Duel.GetAttacker() if not a:IsReleasableByEffect() then return end
 local atk=a:GetAttack() --[[relic-hint]]
 local released=Duel.Release(a,REASON_EFFECT)
 if released>0 and atk>0 then Duel.Damage(1,atk,REASON_EFFECT) end end)
Duel.RegisterEffect(e,0) end"""


def effect(kind: str):
    """Lua for one of this file's shadow relics ('approved_<key>'), '' when it has none in a Duel, None for other kinds."""
    if not (kind.startswith("approved_") and "cursed_" + kind[9:] in CURSED_KEYS):
        return None
    return {
        "youre_getting_triggered": twice_resolve,
        "mass_confusion": control_shuffle,
        "kamikaze_attack": kamikaze,
    }.get(kind[9:], str)()


# ---- Spin to Win -------------------------------------------------------------------------------------------------------
# Reel 1 (coins) and Reel 2 (multiplier): (value, weight in %). The middle comes up most and the high end a bit less than
# the low end (user, 2026-12-27): together they pay about 200 coins a win, half the spins 160 or less, about 1 in 18 spins
# 500 or more, 1,000 at most before a Reel 3 bonus.
REEL_COINS = (
    (10, 7),
    (20, 12),
    (30, 16),
    (40, 17),
    (50, 15),
    (60, 12),
    (70, 9),
    (80, 6),
    (90, 4),
    (100, 2),
)
REEL_MULTIPLIER = (
    (1, 9),
    (2, 15),
    (3, 18),
    (4, 18),
    (5, 14),
    (6, 10),
    (7, 6),
    (8, 4),
    (9, 4),
    (10, 2),
)
# The starting LP of the Duel after Reel 3's "start your next Duel with 1 LP".
ONE_LP = 1
# Reel 3: (effect, value, weight in %). Small effects, good and bad, are common; big ones rare (user, 2026-12-25).
# bonus: % more of the reel coins; heal/hurt: run LP; shop: next shop's prices in %; curse: a random curse on you for the
# next Duel (user, 2026-12-27: a bad result); shiny: a random Deck card turns shiny; reroll: 1 free reroll in the next
# shop; hand/enemy_hand: 1 more card in that opening hand next Duel; copy: a random Deck card gains a copy in the card
# pool; staple: a very strong staple joins the card pool; lose_coins (flat) and lose_share (% of your coins);
# relic/lose_relic; the two ultra-bad ones that replaced "lose the run" (user, 2026-12-27): lose_all (every coin) and
# one_lp (the next Duel starts at 1 LP).
REEL_EFFECTS = (
    ("nothing", 0, 9.5),
    ("bonus", 10, 9),
    ("heal", 500, 8),
    ("shop", -10, 6),
    ("shop", 10, 6),
    ("hurt", 500, 5),
    ("shiny", 0, 5),
    ("bonus", 20, 5),
    ("heal", 1000, 4),
    ("curse", 0, 4),
    ("reroll", 0, 4),
    ("copy", 0, 4),
    ("lose_coins", 50, 4),
    ("shop", -20, 3),
    ("shop", 20, 3),
    ("hand", 1, 3),
    ("enemy_hand", 1, 3),
    ("hurt", 1000, 2),
    ("bonus", 50, 2),
    ("heal", 2000, 1.5),
    ("lose_share", 25, 1.5),
    ("relic", 0, 1.5),
    ("lose_relic", 0, 1.5),
    ("staple", 0, 1.5),
    ("shop", -30, 1),
    ("shop", 30, 1),
    ("bonus", 100, 0.5),
    ("lose_all", 0, 0.25),
    ("one_lp", ONE_LP, 0.25),
)
REEL_LINE = "Spin to Win"  # the payout line of the slot coins
LOST_LINE = "Spin to Win loss"  # the payout line of the coins Reel 3 takes
MIN_RUN_LP = 1  # Reel 3's LP loss never ends the run by itself
# The very strong staples Reel 3's "gain a random staple" deals (user, 2026-12-27: "Mirror Force, Harpie's Feather
# Duster..."), the top of shop_rewards' staple lists.
STAPLES = (
    "Pot of Greed",
    "Graceful Charity",
    "Raigeki",
    "Dark Hole",
    "Heavy Storm",
    "Harpie's Feather Duster",
    "Monster Reborn",
    "Change of Heart",
    "Snatch Steal",
    "Delinquent Duo",
    "Confiscation",
    "Painful Choice",
    "Premature Burial",
    "Mystical Space Typhoon",
    "Scapegoat",
    "Brain Control",
    "Enemy Controller",
    "Mirror Force",
    "Torrential Tribute",
    "Ring of Destruction",
    "Call of the Haunted",
    "Magic Cylinder",
    "Solemn Judgment",
    "Imperial Order",
    "Crush Card Virus",
    "Black Luster Soldier - Envoy of the Beginning",
    "Chaos Emperor Dragon - Envoy of the End",
    "Jinzo",
    "Sangan",
    "Witch of the Black Forest",
    "Breaker the Magical Warrior",
    "Yata-Garasu",
    "Dark Magician of Chaos",
)


def _weighted(rows, rng: Rng):
    """One row of (…, weight) rows, by weight."""
    return rng.choices(rows, weights=[row[-1] for row in rows], k=1)[0]


def owns(run: Run) -> bool:
    import approved_relics as ar

    return ar.has(run, SPIN)


def roll_spin(run: Run, rng: Rng = random) -> None:
    """Before a won Duel's payout: spin the 3 reels into run['slot_spin'] (or clear it without the relic). Last spin's
    next-Duel effects (run['spin_next']) end here: they lasted the Duel that just finished.
    """
    run.pop("spin_next", None)
    if not owns(run):
        run.pop("slot_spin", None)
        return
    coins = _weighted(REEL_COINS, rng)[0]
    multiplier = _weighted(REEL_MULTIPLIER, rng)[0]
    kind, value, _ = _weighted(REEL_EFFECTS, rng)
    run["slot_spin"] = dict(
        coins=coins, multiplier=multiplier, effect=kind, value=value
    )


def spin_coins(run: Run) -> int:
    """The coins the last spin pays: Reel 1 x Reel 2, plus a Reel 3 bonus in % of those coins."""
    spin = run.get("slot_spin") or {}
    coins = int(spin.get("coins", 0)) * int(spin.get("multiplier", 0))
    if spin.get("effect") == "bonus":
        coins += coins * int(spin["value"]) // 100
    return coins


def pay_spin(run: Run, tally: dict, feat_lines) -> None:
    """In the won Duel's payout (campaign_expansion.rewards): the duel feat lines (victory award, feats and pace lines of
    duel_rewards.score) pay nothing, and the slot coins pay instead."""
    if not run.get("slot_spin"):
        return
    for line in feat_lines:
        tally.pop(line, None)
    tally[REEL_LINE] = spin_coins(run)


def spin_notes(run: Run) -> dict:
    """The payout card's note beside the slot line: "40 × 3", "+20%" when Reel 3 added to it."""
    spin = run.get("slot_spin")
    if not spin:
        return {}
    bonus = f" +{spin['value']}%" if spin["effect"] == "bonus" else ""
    return {REEL_LINE: [f"{spin['coins']} × {spin['multiplier']}{bonus}", ""]}


def apply_spin(run: Run, rng: Rng, lp_cap: int, can_build: bool) -> None:
    """After a won Duel is paid: apply Reel 3. `lp_cap` is the run's LP limit after
    healing; `can_build` is False for decks the player does not build from the card pool (no Deck card changes then).
    What happened is written into run['slot_spin'] for the slot window (card, relic, curse names).
    """
    spin = run.get("slot_spin")
    if not spin:
        return
    kind, value = spin["effect"], spin["value"]
    import approved_relics as ar

    if kind == "heal" and ar.can_heal(run, between=True):
        run["lp"] = max(
            run["lp"], min(lp_cap, run["lp"] + int(value * ar.heal_scale(run)))
        )
    elif kind == "hurt":
        run["lp"] = max(MIN_RUN_LP, run["lp"] - value)
    elif kind == "shop":
        run["spin_price"] = value
    elif kind == "reroll":
        run["spin_free_reroll"] = ar.encounter_key(run)
    elif kind in ("hand", "enemy_hand", "curse", "one_lp"):
        _next_duel(run, kind, value, rng)
    elif kind in ("lose_coins", "lose_share", "lose_all"):
        _lose_coins(run, _coins_lost(run, kind, value))
    elif kind in ("copy", "shiny"):
        _deck_card(run, kind, rng, can_build)
    elif kind == "staple" and can_build:
        _staple(run, rng)
    elif kind in ("relic", "lose_relic"):
        _relic(run, kind, rng)


def _next_duel(run: Run, kind: str, value, rng: Rng) -> None:
    """Reel 3 effects of the next Duel (run['spin_next']): a bigger opening hand for one side, a random curse on the
    player (drawn like a boss curse, so never one that clashes with the run's persistent curses) or a 1 LP start.
    """
    if kind == "curse":
        from feedback_update import draw_curses

        drawn = draw_curses(
            rng, 1, run.get("challenge_level", 0), run.get("persistent_curses", [])
        )
        if not drawn:
            return
        run["spin_next"] = dict(curse=drawn[0])
        run["slot_spin"]["curse"] = drawn[0]
    else:
        run["spin_next"] = {kind: value}


def _coins_lost(run: Run, kind: str, value: int) -> int:
    """Coins Reel 3 takes: a flat amount, a share in %, or every coin."""
    if kind == "lose_coins":
        return value
    if kind == "lose_share":
        return run["gold"] * value // 100
    return run["gold"]


def _lose_coins(run: Run, coins: int) -> None:
    coins = min(run["gold"], max(0, int(coins)))
    run["gold"] -= coins
    run["last_gold"] = run.get("last_gold", 0) - coins
    if coins:
        run["last_rewards"][LOST_LINE] = -coins
    run["slot_spin"]["lost"] = coins


def _deck_card(run: Run, kind: str, rng: Rng, can_build: bool) -> None:
    """A random Main Deck card gains a copy in the card pool, or turns shiny for good (profile['shiny_cards'])."""
    import campaign as g
    import storage

    deck = (
        [cid for cid in g.deck(run) if not g.is_extra(cid)] if run.get("pool") else []
    )
    if not deck:
        return
    card = rng.choice(deck)
    if kind == "shiny":
        p = storage.profile()
        # The card pool when the whole Deck is shiny already (user, Dec 26).
        fresh = storage.not_shiny(p, deck) or storage.not_shiny(p, run["pool"])
        if not fresh:
            return
        card = rng.choice(fresh)
        p.setdefault("shiny_cards", []).append(card)
        storage.write(storage.ROOT / "profile.json", p)
    elif can_build:
        run["pool"].append(card)
    else:
        return
    run["slot_spin"]["card"] = card


def _staple(run: Run, rng: Rng) -> None:
    """A random very strong staple (STAPLES) joins the card pool."""
    import campaign as g

    cards = [g.BY_NAME[name]["id"] for name in STAPLES if name in g.BY_NAME]
    if not cards:
        return
    card = rng.choice(cards)
    run["pool"].append(card)
    run["slot_spin"]["card"] = card


def _relic(run: Run, kind: str, rng: Rng) -> None:
    """Gain a random relic the shop could offer, or lose a random owned relic (never a shadow relic)."""
    import campaign as g
    import cursed_relics

    if kind == "relic":
        pool = g.shop_relic_pool(run)
        if not pool:
            return
        key = rng.choice(sorted(pool))
        run["pool"].extend(g.acquire_relic(run, key, rng))
    else:
        shadow = set(run.get("cursed_artifacts", [])) | set(cursed_relics.approved())
        owned = sorted({a for a in run.get("artifacts", []) if a not in shadow})
        if not owned:
            return
        key = rng.choice(owned)
        g.drop_relic(run, key)
    run["slot_spin"]["relic"] = key


# ---- the next Duel and the shop ----------------------------------------------------------------------------------------
def opening_hands(run: Run, hand0: int, hand1: int):
    """Opening hand sizes for the next Duel after Reel 3's "1 more card" results."""
    extra = run.get("spin_next") or {}
    return hand0 + int(extra.get("hand", 0)), hand1 + int(extra.get("enemy_hand", 0))


def duel_curses(run: Run, curses: list) -> list:
    """The next Duel's curses with Reel 3's curse on the player added (for that Duel only: finish_duel clears them)."""
    from feedback_update import dedupe_curses

    key = (run.get("spin_next") or {}).get("curse")
    if not key:
        return curses
    return dedupe_curses(curses + [key], run.get("challenge_level", 0))


def starting_lp(run: Run, lp: int) -> int:
    """The next Duel's starting LP: 1 after Reel 3's "start your next Duel with 1 LP"."""
    return ONE_LP if "one_lp" in (run.get("spin_next") or {}) else lp


def start_duel(run: Run) -> None:
    """A Duel starts: the last shop's price change ends."""
    run.pop("spin_price", None)


def price_factor(run: Run) -> float:
    """The shop price multiplier of Reel 3's discount or markup (1 without one)."""
    return 1 + int(run.get("spin_price", 0) or 0) / 100


def free_reroll(run: Run) -> bool:
    """Whether Reel 3's free shop reroll is still unused in this shop."""
    import approved_relics as ar

    return bool(run.get("spin_free_reroll")) and run[
        "spin_free_reroll"
    ] == ar.encounter_key(run)


def use_free_reroll(run: Run) -> None:
    run.pop("spin_free_reroll", None)
