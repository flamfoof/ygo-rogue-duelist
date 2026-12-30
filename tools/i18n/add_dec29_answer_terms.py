"""Texts of the user's answers of 2026-12-29 in the 12 game languages: Bonz Voyage ties its two cards together, the Machine
Token relics are mandatory, the paused Duel Look, the slur note in online chat and the Deck cards named in the duel log.

dec29_answer_terms.json holds `added` ({lang: {English: text}}), `renamed` ({old English: new English}, both added) and
`mandatory` ({lang: [[optional wording, mandatory wording], ...]}, applied to the Machine Token relics' texts).
"""

import json
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
BASE = ROOT / "assets/data/i18n"
TERMS = json.loads(
    Path(__file__).with_name("dec29_answer_terms.json").read_text(encoding="utf-8")
)
# How the two relics' current texts start; older versions still in the tables stay as they are.
MACHINE_STARTS = (
    "Once per turn, during your End Phase: You can target 1 Machine",
    'Once per Duel, during either player\'s Standby Phase, if you have "Metalmorph" in your Deck: Add it',
)
MACHINE_TEXTS = (
    ("You can target 1 Machine monster", "Target 1 Machine monster"),
    ("You can target 1 face-up Machine monster", "Target 1 face-up Machine monster"),
)
PATTERNS = {"Looked at {0}"}


def _save(path, data):
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n",
        encoding="utf8",
        newline="\n",
    )


def _machine(english):
    """The new English text of a Machine Token relic, or None for any other text."""
    if (
        not english.startswith(MACHINE_STARTS)
        or 'Special Summon 1 "Clone Token"' not in english
    ):
        return None
    for old, new in MACHINE_TEXTS:
        if old in english:
            return english.replace(old, new)
    return None


def _translate(lang, table):
    """The language's table with the old texts replaced in place."""
    out = {}
    for english, local in table.items():
        new = _machine(english)
        if new:
            matching = [pair for pair in TERMS["mandatory"][lang] if pair[0] in local]
            assert len(matching) == 1, (lang, local)
            out[new] = local.replace(*matching[0])
        elif english in TERMS["renamed"]:
            new = TERMS["renamed"][english]
            out[new] = TERMS["added"][lang][new]
        else:
            out[english] = local
    return out


def main():
    for lang, added in TERMS["added"].items():
        path = BASE / f"ui/{lang}.json"
        _save(
            path, {**_translate(lang, json.loads(path.read_text("utf-8-sig"))), **added}
        )
    path = BASE / "ui/ar.overrides.json"
    _save(path, _translate("ar", json.loads(path.read_text("utf-8-sig"))))
    path = BASE / "catalog.json"
    rows = json.loads(path.read_text("utf-8-sig"))
    for row in rows:
        row["en"] = _machine(row["en"]) or TERMS["renamed"].get(row["en"], row["en"])
    have = {row["en"] for row in rows}
    rows += [
        dict(
            group="ui",
            en=english,
            kind="pattern" if english in PATTERNS else "exact",
            ctx="answers of Dec 29",
        )
        for english in TERMS["added"]["de"]
        if english not in have
    ]
    _save(path, rows)


if __name__ == "__main__":
    main()
