"""Words of the "In Effect" list (android/web/src/duel/effect-list.js) in the game's languages.

effect_list_terms.json holds `added` ({lang: {English: text}}). Run once, then rebuild the bundles (build_bundles.py).
"""

import json
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
BASE = ROOT / "assets/data/i18n"
TERMS = json.loads(
    Path(__file__).with_name("effect_list_terms.json").read_text(encoding="utf-8")
)


def _save(path, data):
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n",
        encoding="utf8",
        newline="\n",
    )


def main():
    for lang, added in TERMS["added"].items():
        path = BASE / f"ui/{lang}.json"
        _save(path, {**json.loads(path.read_text("utf-8-sig")), **added})
    path = BASE / "catalog.json"
    rows = json.loads(path.read_text("utf-8-sig"))
    have = {row["en"] for row in rows}
    rows += [
        dict(group="ui", en=english, kind="exact", ctx="duel effect list")
        for english in TERMS["added"]["de"]
        if english not in have
    ]
    _save(path, rows)


if __name__ == "__main__":
    main()
