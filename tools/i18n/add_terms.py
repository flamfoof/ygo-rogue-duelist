"""Adds a batch of interface texts in the 12 game languages from a terms file ({English: {lang: text}}) next to this script.
Never overwrites an existing translation. Run tools/i18n/build_bundles.py afterwards.

Run: python tools/i18n/add_terms.py jan1_draft_afk_terms.json "Draft Quick Match AFK check (2027-01-01)"
"""

import json
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()


def save(path, data):
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n",
        encoding="utf8",
        newline="\n",
    )


def main(terms_file, context):
    """context: where the texts appear, kept in the catalog for translators."""
    base = ROOT / "assets/data/i18n"
    terms = json.loads(Path(__file__).with_name(terms_file).read_text(encoding="utf-8"))
    for lang in next(iter(terms.values())):
        path = base / f"ui/{lang}.json"
        table = json.loads(path.read_text(encoding="utf-8-sig"))
        missing = {en: row[lang] for en, row in terms.items() if en not in table}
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
            "ctx": context,
        }
        for en in terms
        if ("ui", en) not in have
    ]
    if new:
        save(path, rows + new)


if __name__ == "__main__":
    main(*sys.argv[1:])
