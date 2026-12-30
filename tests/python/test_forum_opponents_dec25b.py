"""The second batch of cpu-decks forum decks, placed on 2026-12-25 once UberTrainer3000 sent their cutouts (user: "apply
the other cutouts to the decks that were submitted but not added to the game yet because they were missing a cutout"):
28 new opponents 390-417, each in the tier its Dec 24-25 deck-sim suite put closest to 50%. Gadgets is one duelist with
a Tier 1 and a Tier 2 deck; Kaoruko Himekoji plays only in Endless; Adena's Nursemaid and the Industrial Illusions
Photographer are Opening Duel opponents (tutorial-18 and tutorial-19). Also checks the stall tags given that day.
"""

import json
import random
from pathlib import Path

import campaign as g
import campaign_expansion  # noqa: F401  (adds opponent_deck and the run rules to campaign)
import content
import stall_weights
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "assets/data"
LANGUAGES = ("de", "es", "fr", "it", "pt", "ja", "ko", "zh", "zh-tw", "ar", "id", "tr")
# The second round of each tier (rounds 1, 4 and 7) and the first Endless loop.
TIER_ROUND = {1: 1, 2: 4, 3: 7}
ENDLESS_ROUND, ENDLESS_LOOP = 9, 1
OPENING = 0  # tier 0: the Opening Duel
MAX_PORTRAIT_SIDE = 804
# identity: (name, tiers); every deck is UberTrainer3000's
NEW = {
    390: ("Adena's Nursemaid", [OPENING]),
    391: ("Aileen Rao", [2]),
    392: ("Blue", [1]),
    393: ("Bob McGuire", [1]),
    394: ("Continuous Bomber", [2]),
    395: ("Curator Kanekura", [1]),
    396: ("Daimon", [1]),
    397: ("Gadgets", [1, 2]),
    398: ("Hirutani", [3]),
    399: ("Imori", [2]),
    400: ("Industrial Illusions Photographer", [OPENING]),
    401: ("Johnny Gale", [1]),
    402: ("Kaoruko Himekoji", [4]),
    403: ("Kekeru Goyu", [1]),
    404: ("Kokorano", [3]),
    405: ("Kurijada", [3]),  # Tier 2 -> 3, user 2026-12-28 (tier-moves-2026-12-28.json)
    406: ("Mayumi", [1]),
    407: ("Miyuki Sakurai", [2]),
    408: ("Mr. Karita", [1]),
    409: ("Ms. Chono", [1]),
    410: ("Old Man Dentures", [1]),
    411: ("Puzzle Buyer", [2]),
    412: ("Ridley Sheldon", [2]),
    413: ("Ryuichi Fuwa", [2]),
    414: ("Shotaro Akaboshi", [1]),
    415: ("Shougo Aoyama", [2]),
    416: ("Street Fighter", [2]),
    417: (
        "Warashibe",
        [2],
    ),  # Tier 1 -> 2, user 2026-12-28 (tier-moves-2026-12-28.json)
}
CREATOR = "UberTrainer3000"
# Opening Duel opponent -> its tutorial variant (tutorial-18.ydk is variant 17)
OPENING_VARIANTS = {390: 17, 400: 18}
# Stall decks tagged on 2026-12-25: identity -> the tier whose deck stalls
STALL_DEC25 = {333: 2, 357: 1, 337: 3, 351: 3, 356: 2, 369: 3, 394: 2, 404: 3, 405: 3}


def _json(path):
    return json.loads(path.read_text(encoding="utf8"))


def _rows():
    rows = _json(DATA / "tier-exclusive-opponents.json")["opponents"]
    return {r["character"]: r for r in rows}


def test_each_new_opponent_has_its_name_tiers_and_credit():
    rows = _rows()
    for cid, (name, tiers) in NEW.items():
        row, character = rows[cid], content.CHARACTERS[cid]
        assert character["name"] == name and character.get("opponent_only"), cid
        assert sorted(int(t) for t in row["tier_decks"]) == tiers, name
        assert row["tier"] == max(tiers), name
        assert row["deck"] == row["tier_decks"][str(row["tier"])], name
        assert CREATOR in row["source"] and "2026-12-25" in row["source"], name


def test_each_deck_plays_only_in_its_own_tier():
    index = _json(DATA / "decks/index.json")
    tier4 = _json(DATA / "tier4-decks.json")
    for cid, (name, tiers) in NEW.items():
        for tier, stage in TIER_ROUND.items():
            eligible = cid in content.eligible_opponents(stage, 0)
            assert eligible == (tier in tiers), (name, tier)
            if tier in tiers:
                # A tier move keeps the deck's file name (tier-moves-2026-12-28.json), so look it up by the row.
                assert index[_rows()[cid]["tier_decks"][str(tier)]]
                assert len(content.opponent_record(stage, cid)["main"]) >= 40, name
        endless = cid in content.eligible_opponents(ENDLESS_ROUND, ENDLESS_LOOP)
        assert endless == (4 in tiers) == (str(cid) in tier4), name
        assert (cid in content.TUTORIAL_OPPONENTS) == (OPENING in tiers), name


def test_gadgets_has_a_different_tier_1_and_tier_2_deck():
    tier1 = content.opponent_record(TIER_ROUND[1], 397)
    tier2 = content.opponent_record(TIER_ROUND[2], 397)
    assert sorted(tier1["main"]) != sorted(tier2["main"])
    assert (
        13955608 in tier1["main"] and 13955608 in tier2["main"]
    )  # Stronghold the Moving Fortress


def test_opening_duel_opponents_play_their_forum_decks():
    tutorials = _json(DATA / "tutorial-decks.json")
    for cid, variant in OPENING_VARIANTS.items():
        assert content.TUTORIAL_OPPONENTS[cid] == variant
        assert cid in content.eligible_opponents(0, 0)
        assert tutorials[variant]["name"] == NEW[cid][0] + " - Opening Duel"
        deck = g.opponent_deck(0, random.Random(0), cid, variant)
        assert sorted(deck) == sorted(tutorials[variant]["main"]) and len(deck) == 40


def test_portraits_backgrounds_and_texts_are_in_place():
    rows = _rows()
    tables = {lang: _json(DATA / f"i18n/ui/{lang}.json") for lang in LANGUAGES}
    for cid in NEW:
        row = rows[cid]
        portrait = Image.open(ROOT / "assets/img" / row["sprite"])
        assert portrait.mode == "RGBA", row["sprite"]
        assert portrait.width == portrait.height <= MAX_PORTRAIT_SIDE, row["sprite"]
        assert (ROOT / "assets/img" / row["background"]).is_file(), row["background"]
        for lang, table in tables.items():
            assert row["name"] in table and row["theme"] in table, (row["name"], lang)


def test_stall_decks_are_drawn_less_often():
    for cid, tier in STALL_DEC25.items():
        assert tier in [int(t) for t in _rows()[cid]["tier_decks"]], cid
        assert stall_weights.weight(cid, tier) == stall_weights.WEIGHT, cid
    assert stall_weights.weight(392, 1) == 1.0  # Blue attacks: not a stall deck
    picks = [
        stall_weights.choice(random.Random(seed), [394, 392], 2) for seed in range(4000)
    ]
    assert (
        0.19 < picks.count(394) / len(picks) < 0.27
    )  # weight 0.3 against 1: 3 draws in 13
