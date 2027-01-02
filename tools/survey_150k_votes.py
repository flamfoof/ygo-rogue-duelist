"""The votes of the closed 150K player + Christmas poll, for the Deep Dive minigame and the results page
(android/web/src/survey/survey-150k-data.js). Writes android/web/public/survey-150k-votes.json: totals only, no wishes and
no response IDs. Countries with one player are listed without a count.

Run: python tools/survey_150k_votes.py <survey-150k-answers.csv>   (the CSV comes from tools/export_survey.mjs --150k)
"""

import csv
import json
import re
import runpy
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
PUBLIC = ROOT / "android/web/public"
# The relics of the release that opened the poll. Later ones were on offer for part of it only, so nobody can dive for them.
FIRST_RELICS = ROOT / "tools/relic-site/history/0.2.68.json"
# The Deep Dive questions, whose answers without a vote count too (the sea floor).
DIVES = [
    "fav_character",
    "fav_opponent",
    "fav_relic",
    "fav_pack",
    "fav_shadow_relic",
    "fav_curse",
    "fav_fused_relic",
]
QUESTIONS = DIVES + [
    "least_character",
    "least_opponent",
    "fav_loadout",
    "fav_sleeve",
    "fav_online_mode",
]


def plain_name(question, name):
    """A pack sold in two regions ("... (JP)") counts as one answer."""
    return re.sub(r" \((JP|EN|\d+)\)$", "", name) if question == "fav_pack" else name


def offered(content, question):
    """Every answer a Deep Dive question offered (survey-150k.js pollQuestions); empty for the other questions."""
    if question not in DIVES:
        return set()
    people, artifacts = content["characters"], content["artifacts"]
    fused, retired = set(content["fusedRelics"]), set(content["retiredArtifacts"])
    if question == "fav_character":
        return {people[i]["name"] for i in content["playable"]}
    if question == "fav_opponent":
        ids = {int(i) for i in [*content["cpuDecks"], *content["bossDeckNames"]]}
        ids |= {i for i, person in enumerate(people) if "tier" in person}
        ids -= set(content["ultimateCollectors"])
        return {people[i]["name"] for i in ids if not people[i].get("copycat")}
    if question == "fav_curse":
        return {row[0] for row in content["curses"].values()}
    if question == "fav_pack":
        return {plain_name(question, pack["name"]) for pack in content["packs"]}
    belongs = {
        "fav_relic": lambda key: not key.startswith("cursed_") and key not in fused,
        "fav_shadow_relic": lambda key: key.startswith("cursed_"),
        "fav_fused_relic": lambda key: key in fused,
    }[question]
    return {
        artifacts[key][0]
        for key in artifacts
        if key not in retired and key in content["artifactInfo"] and belongs(key)
    }


def votes(rows, content):
    first = json.loads(FIRST_RELICS.read_text(encoding="utf8"))
    first_relics = {relic["name"] for relic in first.values()}
    questions = {}
    for key in QUESTIONS:
        counts = Counter(plain_name(key, row[key]) for row in rows if row.get(key))
        # An answer the game never offered was sent by hand or from a modded game.
        names = offered(content, key.replace("least_", "fav_"))
        for name in set(counts) - names if names else ():
            print(f"left out of {key}: {name} ({counts.pop(name)})")
        question = questions[key] = {
            "answered": sum(counts.values()),
            "counts": sorted(counts.items(), key=lambda item: (-item[1], item[0])),
        }
        if key not in DIVES:
            continue
        late = names - first_relics if key.endswith("relic") else set()
        question["unpicked"] = sorted(names - late - set(counts) - {""})
        question["late"] = sorted(late & set(counts))
    places = Counter(row["country_code"] for row in rows if row.get("country_code"))
    return {
        "players": len(rows),
        "questions": questions,
        "places": {
            "answered": sum(places.values()),
            "count": len(places),
            "top": sorted(
                ((code, count) for code, count in places.items() if count > 1),
                key=lambda item: (-item[1], item[0]),
            ),
            "few": sorted(code for code, count in places.items() if count == 1),
        },
    }


def main(source):
    with open(source, encoding="utf-8-sig", newline="") as file:
        rows = list(csv.DictReader(file))
    content = json.loads((PUBLIC / "content.json").read_text(encoding="utf8"))
    data = votes(rows, content)
    (PUBLIC / "survey-150k-votes.json").write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf8",
        newline="\n",
    )
    for key, question in data["questions"].items():
        print(key, question["answered"], question["counts"][:2])
    print(f"{data['players']} players, {data['places']['count']} places")


if __name__ == "__main__":
    main(sys.argv[1])
