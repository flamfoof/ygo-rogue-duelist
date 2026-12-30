"""Keep the service's legal card IDs in sync with the actual game catalog.

Run by tools/build_android.py sync() (or python tools/generate_collector_catalog.py [--draft-relics | --shop-prices]).
Writes what the rooms Worker (multiplayer/cloudflare) bundles, so a change here needs a Worker deploy at release:
draft-catalog.json (Draft characters, packs and card weights), draft-relics.json, shop-prices.json (the shop between
Draft Onslaught games) and collector-cards.json (every card's id, name, type and alias), and the card limits inside
android/web/collector-rules.js.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "game"))
import game_path

game_path.install()
import campaign


def generate():
    """Writes the Draft and collector catalogs (see the module docstring)."""
    import card_rarity
    import content

    ids = lambda names: [campaign.BY_NAME[name]["id"] for name in names]

    # A second loadout carries its own signature card ids (Draft Duels, user 2026-11-16).
    def character(i):
        duelist = dict(
            content.CHARACTERS[i], id=i, signatures=ids(content.CHARACTERS[i]["cards"])
        )
        if duelist.get("alternate"):
            duelist["alternate"] = dict(
                duelist["alternate"],
                signatures=ids(duelist["alternate"].get("cards", [])),
            )
        return duelist

    draft = {
        "characters": [character(i) for i in content.PLAYABLE_IDS],
        "packs": content.PACKS,
        # Card id -> pull weight, only for cards whose weight is not 1 (card_rarity.weight).
        "weights": {
            str(card["id"]): card_rarity.weight(card["id"])
            for card in campaign.CARDS
            if card_rarity.weight(card["id"]) != 1
        },
    }
    (ROOT / "multiplayer/cloudflare/draft-catalog.json").write_text(
        json.dumps(draft, separators=(",", ":")), encoding="utf-8"
    )
    generate_draft_relics()
    generate_shop_prices()
    cards = [
        {
            "id": card["id"],
            "name": card["name"],
            "type": card["type"],
            "data": {
                "type": card["data"]["type"],
                "alias": card["data"].get("alias", 0),
            },
        }
        for card in campaign.CARDS
    ]
    (ROOT / "multiplayer/cloudflare/collector-cards.json").write_text(
        json.dumps(cards, separators=(",", ":")), encoding="utf-8"
    )
    rules = json.loads(
        (ROOT / "assets/data/collector-banlist.json").read_text(encoding="utf8")
    )
    limits = {
        card["id"]: rules["names"][card["name"]]
        for card in campaign.CARDS
        if card["name"] in rules["names"]
    }
    path = ROOT / "android/web/src/collector/collector-rules.js"
    source = path.read_text(encoding="utf-8")
    # The limits (card id -> copies allowed) are the JSON inside the first Object.freeze(...) of collector-rules.js
    # (LIMITS); only that part is replaced, so LIMITS must stay the first one in that file.
    start = source.index("Object.freeze(") + len("Object.freeze(")
    end = source.index(");", start)
    path.write_text(
        source[:start] + json.dumps(limits) + source[end:], encoding="utf-8"
    )


def released_version():
    """The newest released game version (highest vX.Y.Z git tag); VERSION when git has no tags."""
    import subprocess

    try:
        tags = subprocess.run(
            ["git", "tag", "-l", "v*"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.split()
    except Exception:
        tags = []
    parse = lambda v: tuple(int(part) for part in v.split("."))
    versions = [
        tag[1:] for tag in tags if all(part.isdigit() for part in tag[1:].split("."))
    ]
    return (
        max(versions, key=parse) if versions else (ROOT / "VERSION").read_text().strip()
    )


def generate_draft_relics():
    """Relics the Draft Screen may offer, with their rarity weights (draft_relics.offers); the Worker reads this list.
    Discord Dec 10 (Ekkoz): the rooms Worker deploys before the clients and offered the new relics to rooms of the
    previous version, whose clients have no name or art for them ("ritual_archive" on a broken picture). A relic that
    is new since the last released version gets after=<that version>: the Worker offers it only to rooms on a newer
    version. Relics already in the list keep their after (or none)."""
    import draft_relics

    path = ROOT / "multiplayer/cloudflare/draft-relics.json"
    try:
        old = {
            relic["key"]: relic.get("after")
            for relic in json.loads(path.read_text(encoding="utf-8"))
        }
    except (OSError, ValueError):
        old = {}
    released = released_version()
    rows = []
    offers = draft_relics.offers()
    # Every offered relic needs a name and artwork in the clients' content (Discord Dec 10): stop the build otherwise.
    import content

    broken = [
        relic["key"]
        for relic in offers
        if relic["key"] not in content.ARTIFACTS
        or not (content.ART_INFO.get(relic["key"]) or {}).get("art")
    ]
    if broken:
        raise SystemExit(
            "Draft relics without a name or artwork in content: " + ", ".join(broken)
        )
    for row in offers:
        after = old.get(row["key"]) if row["key"] in old or not old else released
        rows.append(dict(row, after=after) if after else row)
    path.write_text(json.dumps(rows), encoding="utf-8")
    generate_draft_fusions(released)


def generate_draft_fusions(released):
    """Relic sets that fuse in Draft Duels (draft_relics.fusions, 2026-12-19); the Worker reads this list. The same after
    rule as the relics: a set new since the last release (all of them when the file is first made) fuses only in rooms
    on a newer version, whose clients know the rule."""
    import draft_relics

    path = ROOT / "multiplayer/cloudflare/draft-fusions.json"
    try:
        old = {
            r["key"]: r.get("after")
            for r in json.loads(path.read_text(encoding="utf-8"))
        }
    except (OSError, ValueError):
        old = None
    rows = []
    for row in draft_relics.fusions():
        after = (
            old.get(row["key"]) if old is not None and row["key"] in old else released
        )
        rows.append(dict(row, after=after) if after else row)
    path.write_text(json.dumps(rows), encoding="utf-8")


def generate_shop_prices():
    """The solo and Tag shop's prices for the shop between Draft Onslaught games (onslaught-shop.mjs): coin ranges per
    price tier (single_prices.py), pack prices (pack_prices.py), the Draft relics' prices, and the cards that remove
    Spells and Traps, one of which is always for sale (shop_rewards.py)."""
    import content
    import draft_relics
    import mod_shop
    import pack_prices
    import shop_rewards
    import single_prices

    cards = campaign.CARDS
    data = json.loads(
        (ROOT / "assets/data/card-price-tiers.json").read_text(encoding="utf8")
    )
    prices = {
        "tierRanges": data["ranges"],
        # Cards of the default tier are left out.
        "cardTiers": {
            str(card["id"]): single_prices.tier(card["id"])
            for card in cards
            if single_prices.tier(card["id"]) != 2
        },
        "packPrice": mod_shop.pack_price(None),
        "weakPackPrice": list(pack_prices.WEAK_PACK_PRICE),
        "weakPacks": [
            pack["id"] for pack in content.PACKS if pack_prices.weak(pack["id"])
        ],
        "relics": {
            relic["key"]: content.ARTIFACTS[relic["key"]][1]
            for relic in draft_relics.offers()
        },
        "backrowRemoval": [
            card["id"] for card in cards if card["name"] in shop_rewards.BACKROW_REMOVAL
        ],
    }
    (ROOT / "multiplayer/cloudflare/shop-prices.json").write_text(
        json.dumps(prices, separators=(",", ":")), encoding="utf-8"
    )


if __name__ == "__main__":
    if "--draft-relics" in sys.argv:
        generate_draft_relics()
    elif "--shop-prices" in sys.argv:
        generate_shop_prices()
    else:
        generate()
