"""The HD card art players can download in the installed apps (Settings, Display).

The pictures are YGOPRODeck's full card scans, saved once as WebP and put on GitHub in
their own release (never the "latest" one, which the apps read for game updates). The
game ships the list of packs (android/web/public/hd-card-art.json) with their sizes and
SHA-256, so the size a player is shown is always the measured one.

A published pack is never changed: new cards go into further packs of the same release.

  python tools/hd_card_art.py fetch <pictures folder>
  python tools/hd_card_art.py pack <pictures folder> <packs folder>
  python tools/hd_card_art.py check <packs folder>

Publish the packs before the clients that list them, and never as the latest release:

  gh release create hd-card-art-v1 <packs folder>/*.zip --latest=false
"""

import argparse
import hashlib
import io
import json
import sys
import urllib.error
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mod_card_pictures
from PIL import Image

PUBLIC = Path(__file__).parents[1] / "android" / "web" / "public"
MANIFEST = PUBLIC / "hd-card-art.json"
GAME_PICTURES = Path(__file__).parents[1] / "assets" / "img" / "cards"
# The GitHub release that holds the packs.
TAG = "hd-card-art-v1"
SUFFIX = ".webp"
# Looks like the original at about three quarters of its size; 90 would save nothing.
QUALITY = 82
SLOWEST_METHOD = 6  # WebP's smallest files
# The game's own made-up cards start here; YGOPRODeck has no picture of them.
FIRST_OWN_ID = 190_000_000
PICTURES_PER_SECOND = 5
DOWNLOADERS = 4
# Small enough that a broken download loses little, large enough for few files.
PACK_BYTES = 16_000_000
# A fixed date keeps the packs identical when they are built again.
ZIP_DATE = (2026, 1, 1, 0, 0, 0)


def hd_picture(raw: bytes) -> bytes:
    """Return the full-size scan as WebP."""
    out = io.BytesIO()
    with Image.open(io.BytesIO(raw)) as picture:
        picture.convert("RGB").save(out, "WEBP", quality=QUALITY, method=SLOWEST_METHOD)
    return out.getvalue()


def game_ids() -> list[int]:
    """Return the ID of every real card the game has a picture of."""
    ids = (int(picture.stem) for picture in GAME_PICTURES.glob("*.jpg"))
    return sorted(number for number in ids if number < FIRST_OWN_ID)


def fetch(folder: Path) -> int:
    """Download the pictures the folder lacks; return the exit code."""
    folder.mkdir(parents=True, exist_ok=True)
    wanted = [n for n in game_ids() if not (folder / f"{n}{SUFFIX}").exists()]
    print(f"{len(wanted)} pictures to download", flush=True)
    pace = mod_card_pictures.Pace(PICTURES_PER_SECOND)
    with ThreadPoolExecutor(DOWNLOADERS) as pool:
        jobs = {
            n: pool.submit(
                mod_card_pictures.download, n, folder, pace, hd_picture, SUFFIX
            )
            for n in wanted
        }
        try:
            results = {n: job.result() for n, job in jobs.items()}
        except urllib.error.HTTPError as error:
            pool.shutdown(cancel_futures=True)
            sys.exit(f"YGOPRODeck refused ({error}). Try again in some hours.")
    problems = {n: result for n, result in results.items() if result != "ok"}
    print(f"Done, {len(problems)} without a picture: {problems}")
    return 0 if all(result == "missing" for result in problems.values()) else 1


def published() -> dict:
    """Return the game's list of packs, empty before the first one."""
    if MANIFEST.exists():
        return json.loads(MANIFEST.read_text("utf-8"))
    return {"tag": TAG, "packs": []}


def split(pictures: list[Path]) -> list[list[Path]]:
    """Divide the pictures into groups of about PACK_BYTES."""
    groups, size = [[]], 0
    for picture in pictures:
        if size >= PACK_BYTES:
            groups.append([])
            size = 0
        groups[-1].append(picture)
        size += picture.stat().st_size
    return [group for group in groups if group]


def write_pack(pictures: list[Path], target: Path) -> dict:
    """Store the pictures in one ZIP and return its line for the manifest."""
    with zipfile.ZipFile(target, "w", zipfile.ZIP_STORED) as archive:
        for picture in pictures:
            archive.writestr(
                zipfile.ZipInfo(picture.name, ZIP_DATE), picture.read_bytes()
            )
    return {
        "name": target.name,
        "bytes": target.stat().st_size,
        "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "ids": [int(picture.stem) for picture in pictures],
    }


def pack(folder: Path, packs: Path) -> int:
    """Put pictures no pack has yet into new packs; return the exit code."""
    packs.mkdir(parents=True, exist_ok=True)
    manifest = published()
    packed = {card_id for row in manifest["packs"] for card_id in row["ids"]}
    pictures = sorted(folder.glob(f"*{SUFFIX}"), key=lambda path: int(path.stem))
    fresh = [picture for picture in pictures if int(picture.stem) not in packed]
    for group in split(fresh):
        name = f"hd-cards-{len(manifest['packs']) + 1:03}.zip"
        manifest["packs"].append(write_pack(group, packs / name))
    text = json.dumps(manifest, separators=(",", ":")) + "\n"
    MANIFEST.write_text(text, "utf-8", newline="\n")
    total = sum(row["bytes"] for row in manifest["packs"])
    print(f"{len(manifest['packs'])} packs, {total / 1e6:.1f} MB")
    return 0


def check(packs: Path) -> int:
    """Compare the folder's packs with the game's list; return the exit code."""
    wrong = []
    for row in published()["packs"]:
        path = packs / row["name"]
        if (
            not path.exists()
            or hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]
        ):
            wrong.append(row["name"])
    print("Packs that differ from the game's list:", wrong or "none")
    return 1 if wrong else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    actions = parser.add_subparsers(dest="action", required=True)
    actions.add_parser("fetch").add_argument("pictures", type=Path)
    packing = actions.add_parser("pack")
    packing.add_argument("pictures", type=Path)
    packing.add_argument("packs", type=Path)
    actions.add_parser("check").add_argument("packs", type=Path)
    options = parser.parse_args()
    if options.action == "fetch":
        return fetch(options.pictures)
    if options.action == "pack":
        return pack(options.pictures, options.packs)
    return check(options.packs)


if __name__ == "__main__":
    sys.exit(main())
