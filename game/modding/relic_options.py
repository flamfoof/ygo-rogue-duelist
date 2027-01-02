"""Settings the Mod Maker's relic blocks gained (user, Dec 26 2026): which cards a moment is about, how much damage, how
many cards an action takes and from where, coins to toss, costs for any "you can" effect, and the blocks of
data/mod-blocks.json used in a relic. mod_relic_blocks.py calls this only for a block that has one of these settings, so
a relic made before them keeps its Lua and its text. data/mod-blocks.json ("relics") lists the settings for the Maker.
"""

import mod_blocks

SETTINGS = mod_blocks.DATA["relics"]
LOAD_LUA = (
    'if not Randomizer then Duel.LoadScript("randomizer.lua") end\n'
    + mod_blocks.LOAD_LUA.strip()
)
SIDES = ("you", "opponent", "either")
# "At the start of your ..." moments: (words, event code, whether the event comes again and again while the phase lasts).
PHASES = {
    "draw": ("Draw Phase", "EVENT_PHASE_START+PHASE_DRAW", False),
    "main1": ("Main Phase 1", "EVENT_PHASE_START+PHASE_MAIN1", False),
    "battle_start": ("Battle Phase", "EVENT_PHASE_START+PHASE_BATTLE_START", False),
    "battle_end": ("Battle Phase", "EVENT_PHASE+PHASE_BATTLE", True),
    "main2": ("Main Phase 2", "EVENT_PHASE_START+PHASE_MAIN2", False),
}
PHASE_LABELS = [
    ("draw", "Draw Phase"),
    ("main1", "Main Phase 1"),
    ("battle_start", "Battle Phase"),
    ("battle_end", "Battle Phase (its end)"),
    ("main2", "Main Phase 2"),
]
# "When a card is <moved to> <moved from>": place -> (words, Lua test on the card c). Drawing is not "added to the hand".
MOVED_FROM = {
    "any": ("from anywhere", "c:GetPreviousLocation()~=0"),
    "hand": ("from the hand", "c:IsPreviousLocation(LOCATION_HAND)"),
    "deck": ("from the Deck", "c:IsPreviousLocation(LOCATION_DECK)"),
    "extra": ("from the Extra Deck", "c:IsPreviousLocation(LOCATION_EXTRA)"),
    "field": ("from the field", "c:IsPreviousLocation(LOCATION_ONFIELD)"),
    "mzone": ("from the Monster Zone", "c:IsPreviousLocation(LOCATION_MZONE)"),
    "st": ("from the Spell & Trap Zone", "c:IsPreviousLocation(LOCATION_SZONE)"),
    "gy": ("from the GY", "c:IsPreviousLocation(LOCATION_GRAVE)"),
    "banished": ("from the banishment", "c:IsPreviousLocation(LOCATION_REMOVED)"),
}
MOVED_TO = {
    "any": ("moved", "true"),
    "gy": ("sent to the GY", "c:IsLocation(LOCATION_GRAVE)"),
    "banished": ("banished", "c:IsLocation(LOCATION_REMOVED)"),
    "hand": (
        "added or returned to the hand",
        "c:IsLocation(LOCATION_HAND) and not c:IsReason(REASON_DRAW)",
    ),
    "deck": ("returned to the Deck", "c:IsLocation(LOCATION_DECK)"),
    "extra": ("returned to the Extra Deck", "c:IsLocation(LOCATION_EXTRA)"),
    "field": ("Summoned or placed on the field", "c:IsLocation(LOCATION_ONFIELD)"),
}
# A card that only changes its zone or its controller on the field did not go anywhere.
_CHANGED_PLACE = (
    "c:GetPreviousLocation()~=c:GetLocation() "
    "and not (c:IsPreviousLocation(LOCATION_ONFIELD) and c:IsLocation(LOCATION_ONFIELD))"
)
# The event of each card moment (mod-blocks.lua R.Event) a relic can listen to.
_EVENT_CODES = {
    "returned_to_deck": "EVENT_TO_DECK",
    "control_changes": "EVENT_CONTROL_CHANGED",
    "position_changed": "EVENT_CHANGE_POS",
    "searched_from_deck": "EVENT_TO_HAND",
    "lp_paid": "EVENT_PAY_LPCOST",
    "used_as_material": "EVENT_BE_MATERIAL",
    "attack_declared_on": "EVENT_ATTACK_ANNOUNCE",
    "cards_drawn": "EVENT_DRAW",
}
# The same for a moment whose event depends on one of its settings: block -> (setting, value -> events).
_EVENT_CODES_BY = {
    "yours_destroys": (
        "by",
        {"battle": ["EVENT_BATTLE_DESTROYED"], "effect": ["EVENT_DESTROYED"]},
    ),
    "lp_moves": (
        "what",
        {
            "gain": ["EVENT_RECOVER"],
            "damage": ["EVENT_DAMAGE"],
            "battle": ["EVENT_DAMAGE"],
            "effect": ["EVENT_DAMAGE"],
        },
    ),
    "card_is_set": (
        "card",
        {"monster": ["EVENT_MSET"], "st": ["EVENT_SSET"]},
    ),
}
_MONSTER = {"kind": "monster"}
_ST = {"kind": "st"}
# Each action that picks cards, as the general action's settings (R.RelicMove): what happens, whose, where, which.
_PICKS = {
    "destroy_random": ("destroy", "opp", "mzone", {}, True),
    "destroy_random_spell_trap": ("destroy", "opp", "st", _ST, True),
    "destroy_own_random": ("destroy", "you", "mzone", {}, True),
    "banish_random": ("banish", "opp", "mzone", {}, True),
    "bounce_random": ("hand", "opp", "mzone", {}, True),
    "banish_opponent_gy": ("banish", "opp", "gy", {}, True),
    "destroy_choose": ("destroy", "opp", "mzone", {}, False),
    "destroy_spell_trap_choose": ("destroy", "opp", "field", _ST, False),
    "bounce_choose": ("hand", "opp", "mzone", {}, False),
    "banish_choose": ("banish", "opp", "mzone", {}, False),
    "search_deck": ("hand", "you", "deck", _MONSTER, True),
    "search_spell": ("hand", "you", "deck", {"kind": "spell"}, True),
    "search_trap": ("hand", "you", "deck", {"kind": "trap"}, True),
    "search_deck_choose": ("hand", "you", "deck", _MONSTER, False),
    "search_choose": ("hand", "you", "deck", _MONSTER, False),
    "search_spell_choose": ("hand", "you", "deck", {"kind": "spell"}, False),
    "search_trap_choose": ("hand", "you", "deck", {"kind": "trap"}, False),
    "recover_gy": ("hand", "you", "gy", _MONSTER, True),
    "recover_gy_choose": ("hand", "you", "gy", _MONSTER, False),
    "recover_spell": ("hand", "you", "gy", {"kind": "spell"}, True),
    "revive": ("summon", "you", "gy", _MONSTER, True),
    "revive_choose": ("summon", "you", "gy", _MONSTER, False),
    "summon_from_deck": ("summon", "you", "deck", {**_MONSTER, "level_max": 4}, True),
    "summon_choose": ("summon", "you", "hand", _MONSTER, False),
    "set_spell_trap": ("set", "you", "deck", _ST, True),
    "discard_random": ("discard", "you", "hand", {}, True),
    "opponent_discard_random": ("discard", "opp", "hand", {}, True),
    "gy_to_deck": ("deck", "you", "gy", {}, True),
}
_FROM_ZONE = {"hand_deck": "deck_hand"}
# What happens to the cards: (verb, the words after them).
_DESTINATIONS = {
    "destroy": ("destroy", ""),
    "summon": ("Special Summon", ""),
    "banish": ("banish", ""),
    "banish_down": ("banish", " face-down"),
    "grave": ("send", " to the GY"),
    "deck": ("shuffle", " into the Deck"),
    "decktop": ("place", " on top of the Deck"),
    "deckbottom": ("place", " on the bottom of the Deck"),
    "set": ("Set", ""),
    "discard": ("discard", ""),
    "give": ("give control of", " to the other player"),
}
_POSITIONS = {
    "attack": " in Attack Position",
    "defense": " in Defense Position",
    "facedown": " in face-down Defense Position",
}
# Actions whose result cannot be read on the board: "and if you do" after one of them always goes on.
_UNSEEN = {
    "extra_normal_summon",
    "it_unaffected",
    "it_pierce",
    "it_indestructible_battle",
    "it_cannot_attack",
    "it_negate",
    "negate_attack",
    "redirect_attack",
}


def _bits(selector):
    import randomizer

    return randomizer._piece_bits(dict(selector))


def _lua(value):
    import randomizer

    return randomizer._lua(value)


# ---- which cards
def filter_lua(selector, card="c") -> str:
    """Lua: whether a card is one a filter ({"race": "Dragon", "level_max": 4...}) names."""
    return f"Randomizer.lib.real_sel({card},{_lua(_bits(selector))})"


def filter_words(selector, many=False) -> str:
    return mod_blocks.noun({**_MONSTER, **selector}, many)


def check_filter(selector) -> None:
    """Raises ValueError when a filter has a setting that does not exist or a wrong value."""
    known = {*mod_blocks.DATA["selector"], "setname", "codes", "mentions_name"}
    if not isinstance(selector, dict) or set(selector) - known:
        raise ValueError("a card filter has a setting the game does not know")
    for name, value in selector.items():
        setting = mod_blocks.DATA["selector"].get(name)
        if setting:
            mod_blocks.check_setting(name, setting, value)


def settings_of(block, part) -> dict:
    """The new settings this block has, of those data/mod-blocks.json lists for it."""
    known = SETTINGS[part].get(block.get("k"), {})
    return {
        name: block[name] for name in known if block.get(name) not in (None, "", {})
    }


def check(block, part) -> None:
    for name, value in settings_of(block, part).items():
        setting = SETTINGS[part][block["k"]][name]
        if setting["type"] == "filter":
            if isinstance(value, dict):
                check_filter(value)
        else:
            mod_blocks.check_setting(name, setting, value)


def needs_library(value) -> bool:
    """Whether a relic's effects use randomizer.lua and mod-blocks.lua: a card block, a filter or a new setting."""
    if isinstance(value, list):
        return any(needs_library(item) for item in value)
    if not isinstance(value, dict):
        return False
    if value.get("link") or isinstance(value.get("monster"), dict):
        return True
    key = str(value.get("k", ""))
    if key.startswith("c:") and (
        mod_blocks.spec_of({**value, "k": key[2:]})
        or key[2:] in mod_blocks.DATA["relic_costs"]
    ):
        return True
    if any(settings_of(value, part) for part in SETTINGS if key in SETTINGS[part]):
        return True
    return any(needs_library(value.get(part)) for part in ("when", "if", "do"))


# ---- moments
def moment_lua(when, group: str) -> str:
    """Lua: the tests a moment's own settings add (group: the Lua of the moment's cards)."""
    tests = []
    if isinstance(when.get("cards"), dict) and when["cards"]:
        test = filter_lua(when["cards"])
        tests.append(f"({group}):IsExists(function(c) return {test} end,1,nil)")
    if when.get("amount"):
        tests.append(f"ev>={int(when['amount'])}")
    if when.get("by") in ("battle", "effect"):
        tests.append(f"r&REASON_{when['by'].upper()}~=0")
    return "".join(f" and {test}" for test in tests)


def place_labels(places) -> list:
    return [(place, words) for place, (words, _) in places.items()]


def moved_lua(when, player) -> str:
    """Lua: whether the player's card c went from and to the places of a "card_moves" moment."""
    _, was = MOVED_FROM[when.get("moved_from") or "any"]
    _, now = MOVED_TO[when.get("moved_to") or "any"]
    return f"c:IsPreviousControler({player}) and {_CHANGED_PLACE} and {was} and {now}"


def moment_group(when, player, me, op) -> str:
    """Lua: the cards of a moment that has no "it" (mod_relic_blocks._it_group)."""
    if when["k"] in ("spell_activated", "trap_activated", "monster_effect"):
        return "Group.FromCards(re:GetHandler())"
    if when["k"] == "discarded":
        return f"eg:Filter(function(c) return c:IsPreviousControler({player}) and c:IsReason(REASON_DISCARD) end,nil)"
    return f"eg:Filter(function(c) return c:IsControler({player}) end,nil)"


def moment_words(when, words: str) -> str:
    """A moment's text with its cards and amount: "When your Dragon monster is destroyed", "When you take 500 or more
    battle damage"."""
    cards = when.get("cards")
    if isinstance(cards, dict) and cards:
        monster = SETTINGS["when"][when["k"]]["cards"].get("monster")
        named = mod_blocks.noun({**(_MONSTER if monster else {}), **cards})
        if when["k"] == "drawn":
            words += " " + mod_blocks.article(named)
        else:
            for plain in (
                "a card",
                "monster effect",
                "Spell Card",
                "Trap Card",
                "monster",
                "card",
            ):
                if plain in words:
                    said = {
                        "a card": mod_blocks.article(named),
                        "monster effect": f"{named}'s effect",
                    }
                    words = words.replace(plain, said.get(plain, named), 1)
                    break
    by = {"battle": "battle ", "effect": "effect "}.get(when.get("by"), "")
    amount = f"{int(when['amount']):,} or more " if when.get("amount") else ""
    if when["k"] == "lp_gained":
        return words.replace("LP", amount + "LP")
    return (
        words.replace("battle damage", amount + "battle damage")
        .replace("take damage", f"take {amount}{by}damage")
        .replace("takes damage", f"takes {amount}{by}damage")
    )


def card_moment(piece, me) -> tuple[list, str]:
    """(event codes, Lua condition) of a card moment block ("If a card is returned to your Deck") in a relic."""
    key = piece["k"]
    moment = f"Randomizer.RelicMoment({_lua(piece)},e,{me},eg,ep,ev,re,r,rp)"
    if key == "rolled":
        code = "EVENT_TOSS_COIN" if piece["what"] == "coin" else "EVENT_TOSS_DICE"
    elif key == "becomes_target":
        attack = piece["by"] == "attack"
        code = "EVENT_BE_BATTLE_TARGET" if attack else "EVENT_BECOME_TARGET"
    elif key == "activation_negated":
        return ["EVENT_CHAIN_NEGATED", "EVENT_CHAIN_DISABLED"], moment
    elif key in _EVENT_CODES_BY:
        setting, codes = _EVENT_CODES_BY[key]
        return codes[piece[setting]], moment
    else:
        code = _EVENT_CODES[key]
    return [code], moment


# ---- actions that pick cards
def _pick(block) -> dict:
    """The general action (R.RelicMove) a picking block with new settings is."""
    import mod_relic_blocks

    to, side, zone, which, at_random = _PICKS[block["k"]]
    selector = dict(which)
    monster = block.get("monster")
    if isinstance(monster, dict):
        selector |= monster
    elif monster and monster != "any":
        selector |= _old_monster(monster, mod_relic_blocks)
    if block["k"] == "search_deck_choose":
        selector["level_max"] = block["n"]
    selector |= block.get("cards") or {}
    if block["k"] == "summon_choose":
        source = block.get("from", "hand")
        zone = _FROM_ZONE.get(source, source)
    amount = block.get("many") or (block["n"] if block["k"] == "gy_to_deck" else 1)
    return {
        **selector,
        "to": block.get("to") or to,
        "side": block.get("from_side") or side,
        "zone": block.get("zone") or zone,
        "n": amount,
        "up_to": bool(block.get("up_to")),
        "random": block["pick"] == "random" if block.get("pick") else at_random,
        "position": block.get("position") or "either",
    }


def _old_monster(monster, blocks) -> dict:
    """A one-value monster setting (a Type, an Attribute, "set:Harpie", "kind:low") as a filter."""
    if monster.startswith("set:"):
        name = monster[4:]
        return {"setcode": blocks.archetypes().get(name, 0), "setname": name}
    if monster.startswith("kind:"):
        kind = monster[5:]
        return {
            "low": {"level_max": 4},
            "high": {"level_min": 5},
            "token": {"token": True},
        }.get(kind, {"frame": kind})
    return {"race" if monster in blocks.RACE_CONST else "attr": monster}


def maker_tables() -> dict:
    """The tables the Mod Maker's preview writes a relic's text with (mod-maker/relic-block-text.js)."""
    return dict(picks=_PICKS, destinations=_DESTINATIONS, positions=_POSITIONS)


def is_pick(block) -> bool:
    return block["k"] in _PICKS and bool(settings_of(block, "do"))


def pick_lua(block, me) -> str:
    return f"Randomizer.RelicMove(e,{me},{_lua(_bits(_pick(block)))})"


def pick_possible(block, me) -> str:
    return f"Randomizer.RelicCanMove(e,{me},{_lua(_bits(_pick(block)))})"


def pick_words(block) -> str:
    """ "destroy up to 2 random Dragon monsters your opponent controls"."""
    piece = _pick(block)
    amount, to = piece["n"], piece["to"]
    piece.setdefault("kind", "monster" if piece["zone"] == "mzone" else "card")
    if piece["kind"] == "card":
        del piece["kind"]
    cards = mod_blocks.noun(piece, amount != 1)
    up_to = "up to " if piece["up_to"] and amount != 1 else ""
    chance = "random " if piece["random"] else ""
    counted = f"{up_to}{amount} {chance}{cards}"
    if to == "discard":
        who = "your opponent discards" if piece["side"] == "opp" else "discard"
        return f"{who} {counted}"
    on_field = piece["zone"] in ("mzone", "st", "field")
    if to == "hand":
        owner = (
            ""
            if piece["side"] == "both"
            else " your" if piece["side"] == "you" else " their"
        )
        verb, after = (
            ("return", " to the hand")
            if on_field
            else ("add", f" to{owner or ' the'} hand")
        )
    else:
        verb, after = _DESTINATIONS[to]
    where = mod_blocks.from_words(piece)
    position = _POSITIONS.get(piece["position"], "") if to == "summon" else ""
    return f"{verb} {counted} {where}{after}{position}"


# ---- coins, limits, costs, "and if you do"
def coins(block) -> tuple[int, int] | None:
    """(coins, Heads needed) of a "coin toss is heads" block that tosses more than one coin, else None."""
    count, heads = block.get("coins") or 1, block.get("heads") or 1
    return None if count == 1 else (count, min(count, heads))


def coin_lua(block, me) -> str | None:
    tossed = coins(block)
    if not tossed:
        return None
    count, heads = tossed
    return (
        f"do local heads=0 for _,v in ipairs({{Duel.TossCoin({me},{count})}}) do if v==COIN_HEADS then heads=heads+1 end end "
        f"if heads<{heads} then return end end "
    )


def coin_words(block) -> str | None:
    tossed = coins(block)
    if not tossed:
        return None
    count, heads = tossed
    needed = "all are heads" if heads == count else f"{heads} or more are heads"
    return f"toss {count} coins, and if {needed}, "


def times(block) -> int:
    """How often a "once per turn" or "once per duel" block lets the effect happen."""
    return int(block.get("times") or 1)


def times_words(block, words: str) -> str:
    count = times(block)
    return words if count == 1 else words.replace("once", f"up to {count} times")


def cost_lua(costs, me, cost_of) -> tuple[str, str]:
    """(Lua test that every cost can be paid, Lua that pays them) for a "you can" effect. cost_of: how
    mod_relic_blocks reads its own cost blocks."""
    tests, pays = [], []
    for block in costs:
        if block["k"].startswith("c:"):
            piece = _lua(card_piece(block))
            tests.append(f"Randomizer.RelicCost(e,{me},{piece},false)")
            pays.append(f"Randomizer.RelicCost(e,{me},{piece},true)")
        elif block["k"] == "cost_lp":
            tests.append(f"Duel.CheckLPCost({me},{block['n']})")
            pays.append(f"Duel.PayLPCost({me},{block['n']})")
        else:
            test, where, how, hint, count = cost_of(block)
            which = f"function(x) return {test} end"
            tests.append(
                f"Duel.IsExistingMatchingCard({which},{me},{where},0,{count},nil)"
            )
            pays.append(
                f"do Duel.Hint(HINT_SELECTMSG,{me},{hint}) local g=Duel.SelectMatchingCard({me},{which},{me},{where},0,{count},{count},nil) "
                f"if #g<{count} then return end {how} end"
            )
    return " and ".join(tests), " ".join(pays) + " "


def card_piece(block) -> dict:
    """A "c:" block of data/mod-blocks.json as its Lua reads it."""
    import randomizer

    piece = {**block, "k": block["k"][len("c:") :]}
    return mod_blocks.engine_piece(piece, randomizer._piece_bits)


def chain_lua(blocks, actions) -> str:
    """The actions in order. An action linked "if_done" runs only when the one before it did something, and one that
    can stop the effect ("your opponent can discard 1 card to negate this effect") ends it.
    """
    out = ""
    ends = 0
    for i, (block, action) in enumerate(zip(blocks, actions)):
        following = blocks[i + 1] if i + 1 < len(blocks) else {}
        watched = following.get("link") == "if_done" and block["k"] not in _UNSEEN
        if watched:
            out += "local was=Randomizer.RelicBoard() "
        if _can_stop(block):
            out += f"if {action}=='stop' then busy=false return end "
        else:
            out += action + " "
        if watched:
            out += "if Randomizer.RelicBoard()~=was then "
            ends += 1
    return out + "end " * ends


def _can_stop(block) -> bool:
    piece = {**block, "k": block["k"][2:]} if block["k"].startswith("c:") else {}
    return any(
        held.get("k") == "opponent_can_stop"
        for held in mod_blocks.every_piece([{"acts": [piece]}])
    )


def join_words(blocks, texts) -> str:
    out = texts[0]
    for block, text in zip(blocks[1:], texts[1:]):
        out += ", and if you do, " if block.get("link") == "if_done" else ", then "
        out += text
    return out
