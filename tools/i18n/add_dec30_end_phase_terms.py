"""Relic texts that now say when in the End Phase they trigger (user, 2026-12-30), in the 12 game languages: Machine
Duplication and Machine King's Coating at its start, Sacrifices Must Be Made at its end. Each new text is added after the
old one, which older saves and versions still name; a text that is already there stays.

Run: python tools/i18n/add_dec30_end_phase_terms.py [i18n folder]
"""

import json
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
runpy.run_path(str(ROOT / "tools/safe_write.py"))["install"]()
# English: {how the relic's text is recognised: (the old wording, the new one)}.
ENGLISH = {
    'during your End Phase: Target 1 Machine monster you control; Special Summon 1 "Clone Token"': (
        "during your End Phase: Target",
        "at the start of your End Phase: Target",
    ),
    'during your End Phase: Target 1 face-up Machine monster you control; Special Summon 1 "Clone Token"': (
        "during your End Phase: Target",
        "at the start of your End Phase: Target",
    ),
    "During each player's End Phase: That player sends 1 card they control to the GY.": (
        "During each",
        "At the end of each",
    ),
    "During your opponent's End Phase they must send 1 card they control to the GY": (
        "During your opponent's End Phase they",
        "At the end of your opponent's End Phase, they",
    ),
    "During your End Phase you must send 1 card you control to the GY": (
        "During your End Phase you",
        "At the end of your End Phase, you",
    ),
}
# {language: [(the old wording, the new one)]}: exactly one of them fits each text.
WORDING = {
    "ar": [
        (
            "مرة واحدة كل دور، خلال مرحلة النهاية",
            "مرة واحدة كل دور، في بداية مرحلة النهاية",
        ),
        ("خلال مرحلة النهاية", "في نهاية مرحلة النهاية"),
    ],
    "de": [
        ("während deiner End Phase", "zu Beginn deiner End Phase"),
        ("Während der End Phase", "Am Ende der End Phase"),
        ("In der End Phase", "Am Ende der End Phase"),
        ("In deiner End Phase", "Am Ende deiner End Phase"),
    ],
    "es": [
        ("durante tu End Phase", "al principio de tu End Phase"),
        ("Durante la End Phase", "Al final de la End Phase"),
        ("Durante tu End Phase", "Al final de tu End Phase"),
    ],
    "fr": [
        ("durant votre End Phase", "au début de votre End Phase"),
        ("Durant l'End Phase", "À la fin de l'End Phase"),
        ("Durant votre End Phase", "À la fin de votre End Phase"),
    ],
    "id": [
        ("selama End Phase-mu", "di awal End Phase-mu"),
        ("Selama End Phase", "Di akhir End Phase"),
    ],
    "it": [
        ("durante la tua End Phase", "all'inizio della tua End Phase"),
        ("Durante la End Phase", "Alla fine della End Phase"),
        ("Durante la tua End Phase", "Alla fine della tua End Phase"),
    ],
    "ja": [
        (
            "１ターンに１度、自分エンドフェイズに",
            "１ターンに１度、自分エンドフェイズの開始時に",
        ),
        ("のエンドフェイズに", "のエンドフェイズの終了時に"),
    ],
    "ko": [
        ("1턴에 1번, 자신 엔드 페이즈에", "1턴에 1번, 자신 엔드 페이즈 개시시에"),
        ("엔드 페이즈에", "엔드 페이즈 종료시에"),
    ],
    "pt": [
        ("durante sua Fase Final", "no começo da sua Fase Final"),
        ("Durante a Fase Final", "No final da Fase Final"),
        ("Durante sua Fase Final", "No final da sua Fase Final"),
    ],
    "tr": [
        ("Bitiş Aşaman sırasında", "Bitiş Aşamanın başında"),
        ("Bitiş Aşamasında", "Bitiş Aşamasının sonunda"),
        ("Bitiş Aşamanda", "Bitiş Aşamanın sonunda"),
    ],
    "zh": [
        ("1回合1次，自己结束阶段", "1回合1次，自己结束阶段开始时"),
        ("的结束阶段", "的结束阶段结束时"),
    ],
    "zh-tw": [
        ("在我方結束階段", "在我方結束階段開始時"),
        ("的結束階段", "的結束階段結束時"),
    ],
}


def _new_english(english):
    """The new English text, or None for any other text."""
    for sign, wording in ENGLISH.items():
        if sign in english:
            return english.replace(*wording)
    return None


def _new_local(local, wordings):
    """The translation with the first wording that fits replaced."""
    for old, new in wordings:
        if old in local:
            assert local.count(old) == 1, local
            return local.replace(old, new)
    raise ValueError(local)


def _save(path, data):
    path.write_text(
        json.dumps(data, ensure_ascii=False, indent=1) + "\n",
        encoding="utf8",
        newline="\n",
    )


def main(base=ROOT / "assets/data/i18n"):
    """Adds the texts to every language table, the Arabic overrides and the catalog."""
    base = Path(base)
    tables = [(base / f"ui/{lang}.json", lang) for lang in WORDING]
    for path, lang in [*tables, (base / "ui/ar.overrides.json", "ar")]:
        table, out = json.loads(path.read_text(encoding="utf-8-sig")), {}
        for english, local in table.items():
            out[english] = local
            new = _new_english(english)
            if new and new not in table:
                out[new] = _new_local(local, WORDING[lang])
        _save(path, out)
    path = base / "catalog.json"
    rows, out = json.loads(path.read_text(encoding="utf-8-sig")), []
    known = {row["en"] for row in rows}
    for row in rows:
        out.append(row)
        new = _new_english(row["en"])
        if new and new not in known:
            out.append({**row, "en": new})
    _save(path, out)


if __name__ == "__main__":
    main(*sys.argv[1:])
