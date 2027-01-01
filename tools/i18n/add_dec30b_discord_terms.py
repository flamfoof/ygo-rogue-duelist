"""Shadow Betting's load errors and the Virus cards' turn counter (Discord, 2026-12-30) in the 12 game languages.
Translations in dec30b_discord_terms.json ({English: {lang: text}}). Never overwrites an existing translation.

Run: python tools/i18n/add_dec30b_discord_terms.py [i18n folder]
"""

import json
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
TERMS = json.loads(
    Path(__file__).with_name("dec30b_discord_terms.json").read_text(encoding="utf-8")
)


def save(path, data):
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n",
        encoding="utf8",
        newline="\n",
    )


def main(base=ROOT / "assets/data/i18n"):
    base = Path(base)
    for lang in TERMS["Reload"]:
        path = base / f"ui/{lang}.json"
        table = json.loads(path.read_text(encoding="utf-8-sig"))
        missing = {en: row[lang] for en, row in TERMS.items() if en not in table}
        if missing:
            save(path, table | missing)
    path = base / "catalog.json"
    rows = json.loads(path.read_text(encoding="utf-8-sig"))
    have = {(row["group"], row["en"]) for row in rows}
    new = [
        {
            "group": "ui",
            "en": en,
            "kind": "pattern" if "{0}" in en else "exact",
            "ctx": "Shadow Betting errors / Virus turn counter (2026-12-30)",
        }
        for en in TERMS
        if ("ui", en) not in have
    ]
    if new:
        save(path, rows + new)


if __name__ == "__main__":
    main(*sys.argv[1:])
