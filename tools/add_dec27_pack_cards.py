"""Cards the user added to (or took out of) duelists' own packs (from 2026-12-27 on), one pack at a time.

- Item 65: Labyrinth Tank joins the Paradox Brothers' pack (Common, as in Magic Ruler) and Dark Ruler Ha Des joins
  Dartz's pack (Rare, as in every other duelist pack that has it).
- Item 66 (Xiilios, flags Dec 25b #28: loadouts whose supporting packs lack their cards): each of the five loadouts
  named (Power Grid, Living Traps, Magnet Warriors, Egyptian Gods, Fiendish Engine) was checked against its own packs.
  Only Egyptian Gods missed a card: Obelisk the Tormentor joins Marik Ishtar's pack (Rare, like Slifer and Ra there).
  The other four already offer every card of theirs from the duelist's pack. pack_additions stays unread (user: fix
  only these cases).
- 2026-12-29 (user): Dark Magic Attack joins Yami Yugi's pack (Rare, like his other Dark Magician support).
- 2026-12-30 (user): Noah Kaiba's pack gains Negate Attack, Magic Jammer and Giant Rex (Common, as in the other duelist
  packs) and loses Hydro Pressure Cannon and the two Ritual Spells his only Ritual Monster, the LIGHT Shinato, cannot use.
  Yomi Ship joins the same day (Staruniva on Discord; user).

Each card also joins data/character-pack-coverage-additions.json, so _legacy/tests/game/test_character_pack_coverage.py
checks that it can be pulled. Re-running changes nothing. The Draft catalog (multiplayer/cloudflare/draft-catalog.json)
is patched the same way; tools/build_android.py regenerates it in full, which means a rooms Worker deploy at release.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMMON, RARE = "common", "rare"
# Pack id -> (owner in the coverage file, [(card name, pool)]).
ADDITIONS = {
    "DRAFT-YAMI-YUGI": ("Yami Yugi", [("Dark Magic Attack", RARE)]),
    "DRAFT-PARADOX-BROTHERS": ("Paradox Brothers", [("Labyrinth Tank", COMMON)]),
    "DRAFT-DARTZ": ("Dartz", [("Dark Ruler Ha Des", RARE)]),
    "DRAFT-MARIK-ISHTAR": ("Marik Ishtar", [("Obelisk the Tormentor", RARE)]),
    "DRAFT-NOAH-KAIBA": (
        "Noah Kaiba",
        [
            ("Negate Attack", COMMON),
            ("Magic Jammer", COMMON),
            ("Giant Rex", COMMON),
            ("Yomi Ship", COMMON),
        ],
    ),
}
# Pack id -> card names taken out of it.
REMOVALS = {
    "DRAFT-NOAH-KAIBA": [
        "Hydro Pressure Cannon",
        "Contract with the Abyss",
        "Earth Chant",
    ],
}


def card_ids():
    """Card name -> id, from data/cards.json and data/era-cards.json (where the Egyptian God cards are)."""
    ids = {}
    for name in ("cards.json", "era-cards.json"):
        cards = json.loads(
            (ROOT / "assets/data" / name).read_text(encoding="utf-8-sig")
        )
        ids.update({c["name"]: c["id"] for c in cards})
    return ids


def add_to(packs, ids):
    """Add the cards to their packs in a list of pack dicts; True if anything changed."""
    changed = False
    for pack in packs:
        for name, pool in ADDITIONS.get(pack["id"], (None, []))[1]:
            cid = ids[name]
            if cid in pack["common"] or cid in pack["rare"]:
                continue
            pack[pool].append(cid)
            pack.setdefault("rarities", {})[str(cid)] = [
                "Rare" if pool == RARE else "Common"
            ]
            if pool == RARE:
                pack.setdefault("rare_display", []).append(cid)
            changed = True
    return changed


def remove_from(packs, ids):
    """Take the cards out of their packs in a list of pack dicts; True if anything changed."""
    changed = False
    for pack in packs:
        for name in REMOVALS.get(pack["id"], []):
            cid = ids[name]
            for pool in (COMMON, RARE, "rare_display"):
                if cid in pack.get(pool, []):
                    pack[pool].remove(cid)
                    changed = True
            pack.get("rarities", {}).pop(str(cid), None)
    return changed


def change(packs, ids):
    """Apply the additions and removals; True if anything changed."""
    added = add_to(packs, ids)
    return remove_from(packs, ids) or added


def add_coverage(assignments):
    """Record the additions in the coverage list; True if anything changed."""
    changed = False
    for owner, cards in ADDITIONS.values():
        groups = assignments.setdefault(owner, {})
        for name, pool in cards:
            if name not in groups.setdefault(pool, []):
                groups[pool].append(name)
                changed = True
    return changed


def main():
    ids = card_ids()
    path = ROOT / "assets/data/packs.json"
    packs = json.loads(path.read_text(encoding="utf8"))
    if change(packs, ids):
        path.write_text(
            json.dumps(packs, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
        )
        print("changed the packs of", ", ".join(ADDITIONS))
    path = ROOT / "assets/data/character-pack-coverage-additions.json"
    assignments = json.loads(path.read_text(encoding="utf8"))
    if add_coverage(assignments):
        path.write_text(
            json.dumps(assignments, ensure_ascii=False, indent=2) + "\n",
            encoding="utf8",
        )
    path = ROOT / "multiplayer/cloudflare/draft-catalog.json"
    catalog = json.loads(path.read_text(encoding="utf-8"))
    if change(catalog["packs"], ids):
        path.write_text(json.dumps(catalog, separators=(",", ":")), encoding="utf-8")
        print("patched the Draft catalog")


if __name__ == "__main__":
    main()
