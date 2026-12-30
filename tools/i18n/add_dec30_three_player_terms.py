"""Texts of the three-player modes (Draft Onslaught with saving and hexes, Rotating 1v1v1, three-player Tag) and the
Hourfae cards in the 12 game languages. Translations in dec30_three_player_terms.json ({lang: {English: text}}). Never
overwrites an existing translation. Pass a folder to write into another copy of data/i18n.
"""

import json
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
LANGS = ["ar", "de", "es", "fr", "id", "it", "ja", "ko", "pt", "tr", "zh", "zh-tw"]
TERMS = json.loads(
    Path(__file__)
    .with_name("dec30_three_player_terms.json")
    .read_text(encoding="utf-8")
)


def main(base=ROOT / "assets/data/i18n"):
    base = Path(base)
    keys = list(TERMS["de"])
    for lang in LANGS:
        assert set(TERMS[lang]) == set(keys), lang
        path = base / f"ui/{lang}.json"
        table = json.loads(path.read_text(encoding="utf-8-sig"))
        added = {en: local for en, local in TERMS[lang].items() if en not in table}
        if added:
            table.update(added)
            path.write_text(
                json.dumps(table, ensure_ascii=False, indent=1) + "\n",
                encoding="utf8",
                newline="\n",
            )
    path = base / "catalog.json"
    rows = json.loads(path.read_text(encoding="utf-8-sig"))
    have = {(r["group"], r["en"]) for r in rows}
    new = [
        {
            "group": "ui",
            "en": en,
            "kind": "pattern" if "{0}" in en else "exact",
            "ctx": "three-player online modes and their Hourfae cards",
        }
        for en in keys
        if ("ui", en) not in have
    ]
    if new:
        path.write_text(
            json.dumps(rows + new, ensure_ascii=False, indent=1) + "\n",
            encoding="utf8",
            newline="\n",
        )


if __name__ == "__main__":
    main(*sys.argv[1:])
