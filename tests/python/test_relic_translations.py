"""Every relic, shadow relic, curse and Bounty List text the game shows has a translation in all 12 languages.

The texts come from the Python tables, so a new or reworded effect fails here until its translation is added
(tools/i18n/add_*_terms.py). Shadow relics are shown as two boxes, benefit and drawback, which are separate texts for
the client's dictionary: Hollow Chalice's benefit stayed English in Chinese (Discord, 2026-12-25).
"""

import json
import re
from pathlib import Path

import approved_relics
import campaign
import campaign_expansion
import challenge_levels
import content
import pytest

I18N = Path(__file__).resolve().parents[2] / "assets/data/i18n"
LANGS = ("ar", "de", "es", "fr", "id", "it", "ja", "ko", "pt", "tr", "zh", "zh-tw")
# The reward line of the Bounty List banner (bounty-banner.js), as the dictionary's pattern.
BOUNTY_REWARD = "Reward: +{0} coins"
# A longer text equal to its English was not translated; short names may stay (Indonesian keeps relic names).
SHORT_NAME_WORDS = 6


def _norm(text):
    return re.sub(r"\s+", " ", text).strip()


def _halves(key, text):
    """A shadow relic's benefit and drawback, split like cursedParts in experience-ui.js."""
    if key in approved_relics.CURSED_PARTS:
        return approved_relics.CURSED_PARTS[key]
    if ", but " in text:
        good, bad = text.split(", but ", 1)
        return good + ".", bad
    return re.split(r"(?<=\.)\s+(?=[A-Z])", text, maxsplit=1)


def _texts():
    out = set()
    for key, (name, _price, text) in content.ARTIFACTS.items():
        if key in content.RETIRED_ARTIFACTS:
            continue
        out |= {name, text}
        if key.startswith("cursed_") or key in approved_relics.CURSED_PARTS:
            out |= set(_halves(key, text))
    amplified = {"challenge_level": challenge_levels.AMPLIFIED_LEVEL}
    for key, (name, text) in content.CURSES.items():
        out |= {name, text, challenge_levels.curse_description(amplified, key, text)}
    for bounty in campaign_expansion.BOUNTY_OBJECTIVES:
        out |= {bounty["title"], bounty["description"]}
    out.add(BOUNTY_REWARD)
    return {_norm(text) for text in out if re.search("[A-Za-z]", text)}


def _load(path):
    return json.loads((I18N / path).read_text(encoding="utf-8-sig"))


@pytest.mark.parametrize("lang", LANGS)
def test_every_relic_curse_and_bounty_text_is_translated(lang):
    table = {_norm(en): local for en, local in _load(f"ui/{lang}.json").items()}
    # A relic named like a card takes the card's translated name.
    cards = {
        campaign.BY_ID[int(cid)]["name"]
        for cid in _load(f"cards/{lang}.json")
        if int(cid) in campaign.BY_ID
    }
    missing = [
        text
        for text in sorted(_texts() - cards)
        if not table.get(text)
        or (table[text] == text and len(text.split()) >= SHORT_NAME_WORDS)
    ]
    assert missing == []


@pytest.mark.parametrize("lang", LANGS)
def test_midnight_games_card_rules_and_prompts_are_translated(lang):
    """The card and every button label use the same order as their Lua script."""
    cards = _load(f"cards/{lang}.json")
    festival = _load(f"system/{lang}.json")["setnames"]["3920"]
    assert festival
    for cid in range(190000600, 190000634):
        card = campaign.BY_ID[cid]
        name, rules, strings = cards[str(cid)]
        assert name and rules and rules != card["desc"]
        assert len(strings) == len(card["strings"])
        assert all(strings)
        if 3920 in card["data"]["setcodes"]:
            assert festival in name
