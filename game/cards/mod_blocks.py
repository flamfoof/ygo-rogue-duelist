"""The Mod Maker's own effect blocks (user, Dec 26 2026): settings, defaults and card text from data/mod-blocks.json.

randomizer.py calls install() so these blocks stand in its tables beside the real cards' blocks; randomized cards never
get them (real_only). mod-blocks.lua plays them. mod-maker/mod-block-text.js writes the same texts for the Mod Maker's
preview: change both together (tests/js/mod_maker_blocks.test.mjs compares them).
"""

import json
import re

import game_path

DATA = json.loads((game_path.DATA / "mod-blocks.json").read_text(encoding="utf8"))
# Block key -> its definition, whatever its category; an always-on block ("auras") is an action in an effect.
BLOCKS = {
    key: spec for blocks in DATA["blocks"].values() for key, spec in blocks.items()
}
# Older block key -> the settings it gained (data/mod-blocks.json "changed").
CHANGED = {
    key: spec for blocks in DATA["changed"].values() for key, spec in blocks.items()
}
DURATIONS = DATA["durations"]
LOAD_LUA = 'if not Randomizer.mod_blocks then Duel.LoadScript("mod-blocks.lua") end\n'
HELD_KINDS = ("acts", "conds", "costs")


def starts_without_verb(key, first_word) -> bool:
    """Whether "You can" cannot come right before a block's text."""
    return key in BLOCKS and (
        first_word in NO_VERB_FIRST or bool(BLOCKS[key].get("no_verb"))
    )


# How the CPU rates a branch of the "or" block: a card moved or drawn counts CARD_SCORE, an amount (LP, ATK) counts by
# AMOUNT_PER_POINT, and one action never counts more than ACTION_SCORE_MAX.
CARD_SCORE = 10
AMOUNT_PER_POINT = 100
SMALLEST_AMOUNT = 50
ACTION_SCORE_MAX = 40
FEWEST_BRANCHES = 2
MOST_BRANCHES = 5
# An action whose text starts with one of these needs "You can activate this effect; ..." before it. So does one that
# starts with the cards it is about ("no_verb" in mod-blocks.json).
NO_VERB_FIRST = ("if", "during", "at", "randomly")
ALL_IN_SEQUENCE = "Activate all of these effects, in sequence"
_STYPES = {
    "normal": "Normal",
    "quick": "Quick-Play",
    "continuous": "Continuous",
    "equip": "Equip",
    "field": "Field",
    "ritual": "Ritual",
    "counter": "Counter",
}
# Settings that only a monster has: a filter with one of them is about monsters.
_MONSTER_ONLY = (
    "frame",
    "race",
    "attr",
    "level_eq",
    "level_min",
    "level_max",
    "atk_eq",
    "atk_min",
    "atk_max",
    "def_eq",
    "def_min",
    "def_max",
    "pos",
    "non_effect",
    "tribute_summoned",
    "special",
)
_NOUNS = {
    "monster": ("monster", "monsters"),
    "spell": ("Spell", "Spells"),
    "trap": ("Trap", "Traps"),
    "st": ("Spell/Trap", "Spells/Traps"),
    "card": ("card", "cards"),
}
# The kinds of monster that are kinds of card too: real cards write these "Normal Monster".
_CARD_FRAMES = (
    "normal",
    "effect",
    "fusion",
    "ritual",
    "synchro",
    "xyz",
    "pendulum",
    "link",
)
# Older blocks whose amount was a setting before: an amount alone does not make them "changed".
_OLD_AMOUNT = ("banish_gy",)
_ONCE = {"opt": "once per turn", "hopt": "once per turn", "once_duel": "once per Duel"}


def _game():
    """The randomizer module, loaded on first use: a relic may need its tables before any randomized card does."""
    import randomizer

    return randomizer


def install(randomizer):
    """Adds the blocks to the randomizer's tables. Called once, when randomizer.py loads."""
    every_slot = randomizer.ACTIVATED | {"s_equip", "s_field"}
    tables = {
        "conds": randomizer.CONDS,
        "costs": randomizer.COSTS,
        "acts": randomizer.ACTS,
        "auras": randomizer.AURAS,
        "limits": randomizer.LIMITS,
    }
    for category, blocks in DATA["blocks"].items():
        for key, block in blocks.items():
            if key in tables[category] or key in randomizer.CATEGORIES.get(
                category, ()
            ):
                raise ValueError(f'mod-blocks.json: "{key}" is already a block')
            spec = dict(fits=every_slot, text=block["text"], real_only=True, mod=True)
            if category == "conds":
                spec["kind"] = "event" if block.get("event") else "state"
            if block.get("tclause"):
                spec["tclause"] = block["tclause"]
            if block.get("harm"):
                randomizer.SELF_HARM.add(key)
            tables[category][key] = spec
            if category in ("acts", "auras"):
                randomizer.CATEGORIES["acts"][key] = spec


def maker_data() -> dict:
    """data/mod-blocks.json as the Mod Maker reads it (game-data.json "modBlocks"), with each block's name, how many
    effects an "or" block takes, and the actions that hurt their own player (the CPU's score).
    """
    return {
        **{name: value for name, value in DATA.items() if name != "_about"},
        "labels": {key: block["label"] for key, block in BLOCKS.items()},
        "branches": [FEWEST_BRANCHES, MOST_BRANCHES],
        "selfHarm": sorted(_game().SELF_HARM),
    }


# ---- settings
def _is_given(value) -> bool:
    """Whether a setting was filled in: 0 is a value ("0 ATK"), an empty box or an unticked one is not."""
    return value is not None and value is not False and value != ""


def changed(piece):
    """How an older block plays and reads when the piece has one of the settings it gained, else None: a mod made
    before them keeps exactly what it had."""
    spec = CHANGED.get(piece.get("k"))
    if not spec:
        return None
    own = (
        set(DATA["selector"]) | {"setname", "codes", "mentions_name"}
        if spec.get("sel")
        else set()
    )
    news = own | set(spec["params"])
    if piece["k"] in _OLD_AMOUNT:
        news.discard("n")
    given = any(_is_given(piece.get(name)) for name in news)
    return spec if given else None


def spec_of(piece):
    """The piece's definition in data/mod-blocks.json: a new block's, or an older block's new settings; else None."""
    return BLOCKS.get(piece.get("k")) or changed(piece)


def filled(piece):
    """The piece with every setting it leaves out at its default, and what its block fixes (an Equip Spell...)."""
    spec = spec_of(piece)
    defaults = {
        name: setting["default"]
        for name, setting in spec["params"].items()
        if "default" in setting
    }
    given = {name: value for name, value in piece.items() if value not in ("", None)}
    named = any(
        _is_given(piece.get(name)) and piece[name] != []
        for name in (*DATA["selector"], "setname")
    )
    which = {} if named else spec.get("which", {})
    out = {**defaults, **which, **given, **spec.get("fixed", {})}
    if spec.get("sel") == "monster":
        out["kind"] = "monster"
    elif spec.get("sel") == "st" and out.get("kind") not in ("spell", "trap"):
        out["kind"] = "st"
    return out


def check_setting(name, setting, value):
    """Raises ValueError when a setting has a value its block does not take."""
    if setting["type"] == "number":
        number = isinstance(value, (int, float)) and not isinstance(value, bool)
        if not number or not setting["min"] <= value <= setting["max"]:
            raise ValueError(
                f"{name} must be a number between {setting['min']} and {setting['max']}"
            )
    elif setting["type"] == "choice":
        allowed = [option[0] for option in setting["options"]]
        if value not in allowed:
            raise ValueError(f"{name} must be one of {', '.join(map(str, allowed))}")
    elif setting["type"] in ("race", "attr"):
        table = _game().RACES if setting["type"] == "race" else _game().ATTRIBUTES
        if value and value not in table and value not in table.values():
            raise ValueError(f"{name}: {value} is not a Type or Attribute")


def check_piece(piece, usable=None):
    """Raises ValueError when a block of this file, or one it holds, has a wrong setting. usable(category, piece): a
    test each held block must pass (a relic cannot use every card block)."""
    spec = BLOCKS.get(piece.get("k"))
    if not spec:
        return
    for name, setting in {**DATA["selector"], **spec["params"]}.items():
        if piece.get(name) not in (None, ""):
            check_setting(name, setting, piece[name])
    for name, setting in spec["params"].items():
        if setting["type"] == "branches" and len(piece.get(name) or []) < (
            FEWEST_BRANCHES
        ):
            raise ValueError(
                f"an effect to choose from needs at least {FEWEST_BRANCHES} branches"
            )
        if setting["type"] == "branches" and len(piece[name]) > MOST_BRANCHES:
            raise ValueError(f"a block has at most {MOST_BRANCHES} effects to choose")
    for category, pieces in held_lists(piece):
        for held in pieces:
            table = _game().CATEGORIES.get(category, {})
            if held.get("k") not in table or usable and not usable(category, held):
                raise ValueError(f'the block "{held.get("k")}" cannot be used here')
            check_piece(held, usable)


def held_lists(piece):
    """Every list of pieces this piece holds, as (category, list): its own slots and its branches' ones."""
    spec = BLOCKS.get(piece.get("k"))
    if not spec:
        return
    for name, setting in spec["params"].items():
        if setting["type"] in HELD_KINDS:
            yield setting["type"], piece.get(name) or []
        elif setting["type"] == "branches":
            for branch in piece.get(name) or []:
                for category in (*HELD_KINDS, "limits"):
                    yield category, branch.get(category) or []


def uses_blocks(effects) -> bool:
    """Whether any piece of these effects (or of what they hold) is one of these blocks."""
    return any(spec_of(piece) for piece in every_piece(effects))


def every_piece(effects):
    """Each piece of the effects, those inside coins, dice and holding blocks too."""
    waiting = [
        piece
        for effect in effects
        for value in effect.values()
        if isinstance(value, list)
        for piece in value
    ]
    while waiting:
        piece = waiting.pop()
        if not isinstance(piece, dict):
            continue
        yield piece
        waiting += piece.get("tails_acts") or []
        for band in piece.get("bands") or []:
            for category in (*HELD_KINDS, "limits"):
                waiting += band.get(category) or []
        for _, pieces in held_lists(piece):
            waiting += pieces


def _score(piece) -> int:
    """How much one action does, for the CPU's choice between branches."""
    amount = piece.get("n", piece.get("amount", 1))
    if not isinstance(amount, (int, float)):
        amount = 1
    points = (
        amount / AMOUNT_PER_POINT if amount >= SMALLEST_AMOUNT else amount * CARD_SCORE
    )
    points = max(1, min(ACTION_SCORE_MAX, round(points)))
    hurts = piece.get("k") in _game().SELF_HARM or (
        piece.get("k") == "discard_whole_hand" and piece.get("who") in ("you", "both")
    )
    return -points if hurts else points


def engine_piece(piece, as_bits):
    """The piece as mod-blocks.lua reads it: settings filled in, held pieces too, and an "or" block's choice texts.
    as_bits turns a piece's Types and Attributes into engine numbers (randomizer._piece_bits).
    """
    spec = spec_of(piece)
    if not spec:
        return as_bits(dict(piece))
    out = as_bits(filled(piece))
    out["k"] = spec.get("to", piece["k"])
    for name, setting in spec["params"].items():
        if setting["type"] in HELD_KINDS:
            out[name] = [engine_piece(held, as_bits) for held in piece.get(name) or []]
        elif setting["type"] == "race":
            out[name] = _game().RACES.get(out[name], out[name] or 0)
        elif setting["type"] == "attr":
            out[name] = _game().ATTRIBUTES.get(out[name], out[name] or 0)
        elif setting["type"] == "branches":
            branches = piece.get(name) or []
            out[name] = [_engine_branch(branch, as_bits) for branch in branches]
            out["texts"] = [_capital(_branch_text(branch)) for branch in branches]
            out["both_text"] = ALL_IN_SEQUENCE
    return out


def _engine_branch(branch, as_bits):
    made = {
        category: [engine_piece(piece, as_bits) for piece in branch.get(category) or []]
        for category in (*HELD_KINDS, "limits")
    }
    made["score"] = sum(_score(piece) for piece in made["acts"])
    return made


# ---- text
def _capital(text):
    return text[:1].upper() + text[1:]


def _or(items):
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " or " + items[-1]


def _bit_name(value, table):
    """A Type or Attribute by name; the engine's number is turned back into it."""
    if isinstance(value, int):
        return next((name for name, bit in table.items() if bit == value), "")
    return value or ""


def _level_words(piece):
    if piece.get("level_eq"):
        return f"Level {piece['level_eq']}"
    low, high = piece.get("level_min"), piece.get("level_max")
    if low and high:
        return f"Level {low} to {high}"
    if high:
        return f"Level {high} or lower"
    return f"Level {low} or higher" if low else ""


def _stat_words(piece):
    """ " with 1500 or more ATK and 1000 DEF", or nothing."""
    parts = []
    for stat in ("atk", "def"):
        if _is_given(piece.get(f"{stat}_eq")):
            parts.append(f"{piece[f'{stat}_eq']} {stat.upper()}")
        low, high = piece.get(f"{stat}_min"), piece.get(f"{stat}_max")
        if low not in (None, ""):
            parts.append(f"{low} or more {stat.upper()}")
        if high not in (None, ""):
            parts.append(f"{high} or less {stat.upper()}")
    return " with " + " and ".join(parts) if parts else ""


def noun(piece, many=False):
    """The cards a filter names: "face-up Level 4 or lower WATER Warrior monster(s) with 1500 or less ATK"."""
    if piece.get("names"):
        return _or([f'"{name}"' for name in piece["names"]])
    monster_only = any(_is_given(piece.get(name)) for name in _MONSTER_ONLY)
    # only monsters stand in the Monster Zones: "1 card you control" there would also count a Spell
    kind = piece.get("kind") or (
        "monster" if monster_only or piece.get("zone") == "mzone" else "card"
    )
    words = [
        "face-up" if piece.get("faceup") else "",
        "face-down" if piece.get("facedown") else "",
        {"attack": "Attack Position", "defense": "Defense Position"}.get(
            piece.get("pos"), ""
        ),
        "Tribute Summoned" if piece.get("tribute_summoned") else "",
        "Special Summoned" if piece.get("special") else "",
        _level_words(piece),
        "non-Effect" if piece.get("non_effect") else "",
        _bit_name(piece.get("attr"), _game().ATTRIBUTES),
        _bit_name(piece.get("race"), _game().RACES),
        f'"{piece["setname"]}"' if piece.get("setname") else "",
        _capital(piece.get("frame") or ""),
        _STYPES.get(piece.get("stype"), ""),
        _NOUNS.get(kind, _NOUNS["card"])[1 if many else 0],
    ]
    text = " ".join(word for word in words if word)
    if piece.get("frame") in _CARD_FRAMES:  # "1 Fusion Monster", but "1 Toon monster"
        text = text.replace(" monster", " Monster")
    text += _stat_words(piece)
    if piece.get("mentions"):
        verb = "mention" if many else "mentions"
        text += f' that {verb} "{piece.get("mentions_name") or piece["mentions"]}"'
    return text + (" (except Tokens)" if piece.get("not_token") else "")


def article(text):
    """ "a" or "an" before a noun ("a Union monster", "an Aqua monster", "a "Dark Magician"")."""
    first = text.lstrip('"')
    vowel = first[:1].upper() in ("A", "E", "I", "O", "U") and not first.startswith(
        "Uni"
    )
    return ("an " if vowel else "a ") + text


def _ordinal(number: int) -> str:
    """1st, 2nd, 3rd, 4th, 11th."""
    teen = number % 100 in (11, 12, 13)
    return f"{number}" + (
        "th" if teen else {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
    )


def count_words(piece, up_to=False):
    """ "1 card", "up to 2 Dragon monsters"."""
    amount = piece.get("n", 1)
    lead = "up to " if (up_to or piece.get("up_to")) and amount != 1 else ""
    return f"{lead}{amount} {noun(piece, amount != 1)}"


def _where(piece):
    side = {"opp": 1, "both": 2}.get(piece.get("side"), 0)
    return DATA["where"].get(piece.get("zone"), DATA["where"]["mzone"])[side]


def _count_where(piece):
    """ "you control at least 2 Warrior monsters", "there is exactly 1 card in your GY"."""
    how = _word(piece, "how", BLOCKS["count_cards"]["params"]["how"])
    amount = piece["n"]
    counted = f"{how} {amount} {noun(piece, amount != 1)}"
    owner = {"you": "you control", "opp": "your opponent controls"}.get(piece["side"])
    if owner and piece["zone"] in ("mzone", "field"):
        return f"{owner} {counted}"
    return f"there {'is' if amount == 1 else 'are'} {counted} {_where(piece)}"


def from_words(piece):
    """ "from your Deck or GY"; another player's place, or the field, reads as where the cards are."""
    if piece.get("side", "you") != "you" or piece.get("zone") in (
        "mzone",
        "field",
        "st",
    ):
        return _where(piece)
    return DATA["from"].get(piece.get("zone"), "")


def _held_text(category, pieces):
    """Held blocks in words. A held action picks its card as it resolves, so it reads "choose", not "target"."""
    card = {"slot": "m_main", "name": "this card"}
    if category == "conds":
        texts = [_game()._piece_text("conds", p, "m_main").strip() for p in pieces]
        return " and ".join(texts)
    if category == "costs":
        texts = [_game()._fmt(_game().COSTS[p["k"]]["text"], p, card) for p in pieces]
        return " and ".join(texts)
    return _game()._chain(
        pieces, card, lambda piece, card: _action_text(piece, card, "choose")
    )


def _action_text(piece, card, verb="target"):
    target = _game().CATEGORIES["acts"][piece["k"]].get("tclause")
    text = _game()._act_text(piece, card)
    if not target:
        return text
    return re.sub(r"^target\b", verb, _game()._fmt(target, piece, card)) + "; " + text


def _branch_text(branch):
    """One effect of an "or" block: "If (conditions): (cost and target); (effect) (once per turn)"."""
    card = {"slot": "m_main", "name": "this card"}
    acts = branch.get("acts") or []
    text = _game()._chain(acts, card, _action_text)
    if branch.get("costs"):
        text = _held_text("costs", branch["costs"]) + "; " + text
    if branch.get("conds"):
        text = f"if {_held_text('conds', branch['conds'])}: " + _capital(text)
    once = [_ONCE[p["k"]] for p in branch.get("limits") or [] if p["k"] in _ONCE]
    return text + (f" ({once[0]})" if once else "")


def _word(piece, name, setting):
    """A setting as the text says it: a choice's own words, held blocks written out, a card's name."""
    value = piece.get(name)
    if setting is None:
        return "" if value is None else str(value)
    if setting["type"] == "choice":
        return next((o[2] for o in setting["options"] if o[0] == value), str(value))
    if setting["type"] in HELD_KINDS:
        return _held_text(setting["type"], value or [])
    if setting["type"] == "branches":
        return "".join(f"\n● {_capital(_branch_text(b))}." for b in value or []).rstrip(
            "."
        )
    if setting["type"] in ("race", "attr"):
        table = _game().RACES if setting["type"] == "race" else _game().ATTRIBUTES
        return _bit_name(value, table)
    return str(value)


def _says(piece, test):
    """Whether a [[test: ...]] part of a text is said (see _about in mod-blocks.json)."""
    match = re.match(r"(!?)([\w/]+)(?:(!?=)(.+))?$", test)
    denied, names, sign, values = match.groups()
    if sign:
        same = str(piece.get(names)) in values.split("|")
        return same == (sign == "=")
    return any(piece.get(name) for name in names.split("/")) != bool(denied)


def _said_parts(text, piece):
    """The text with its [[test: words]] parts said or left out. Words written after a space get one, unless the text
    before them already ends in one."""
    out = ""
    end = 0
    for part in re.finditer(r"\[\[([^:\]]+):(.*?)\]\]", text):
        out += text[end : part.start()]
        end = part.end()
        if _says(piece, part[1]):
            joined = not out or out.endswith((" ", "\n"))
            out += part[2].lstrip() if joined else part[2]
    return out + text[end:]


def _get_words(piece, what, among=""):
    if piece.get("get") == "summon":
        return f"Special Summon {what}{among}"
    return f"add {what}{among} to your hand"


def say(text, piece, spec=None):
    """A block's text with this piece's settings in it."""
    spec = spec or spec_of(piece)
    settings = spec["params"]
    amount = piece.get("n", 1)
    made = {
        "cards": lambda: count_words(piece),
        "noun": lambda: noun(piece),
        "nouns": lambda: noun(piece, True),
        "noun_n": lambda: noun(piece, amount != 1),
        "count_where": lambda: _count_where(piece),
        "a_noun": lambda: article(noun(piece)),
        "where": lambda: _where(piece),
        "in_zone": lambda: DATA["where"][piece["zone"]][0].replace(
            "you control", "on your field"
        ),
        "from_zone": lambda: from_words(piece),
        "from_zone_side": lambda: from_words(piece),
        "s": lambda: "" if amount == 1 else "s",
        "turns_nth": lambda: _ordinal(piece["turns"]),
        "get_up_to": lambda: _get_words(piece, count_words(piece, True), " among them"),
        "get_it": lambda: _get_words(piece, "it"),
    }
    text = _said_parts(text, piece)
    return re.sub(
        r"\{(\w+)\}",
        lambda m: (
            made[m[1]]() if m[1] in made else _word(piece, m[1], settings.get(m[1]))
        ),
        text,
    )


def with_duration(text, piece):
    """An older block's text with the time its change lasts, when the piece gives one ("... until the end of your next
    turn")."""
    lasts = DURATIONS["words"].get(piece.get("duration"))
    if lasts is None or piece["k"] not in DURATIONS["blocks"]:
        return text
    if lasts and lasts in text:
        return text
    for usual in DURATIONS["usual"]:
        if f" {usual}" in text:
            return text.replace(f" {usual}", lasts, 1)
    return text
