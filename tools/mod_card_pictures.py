"""The Mod Maker site's card pictures (mod-maker/card-pic/<id>.jpg), kept as plain files.

The game downloads the pictures of real cards a mod leaves out from this folder
(android/web/src/mods/mod-card-pictures.js), and so does the Maker's import
(mod-maker/edopro.js). They were passed on by a Pages Function until December 2026,
which billed every picture as a Worker request; plain files cost nothing.

Each picture YGOPRODeck lists is downloaded once and scaled to the game's card size.
Run it again to fetch only what is missing, such as newly released cards. The folder
is not in git, so a deploy needs it in the site's folder: check it first.

  python tools/mod_card_pictures.py fetch <site folder>/card-pic
  python tools/mod_card_pictures.py check <site folder>/card-pic
"""

import argparse
import io
import json
import sys
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

# The real cards the Maker offers, some under IDs YGOPRODeck does not list.
MAKER_CARDS = Path(__file__).parents[1] / "mod-maker" / "data" / "edopro-cards.json"
CARD_LIST = "https://db.ygoprodeck.com/api/v7/cardinfo.php"
PICTURE = "https://images.ygoprodeck.com/images/cards/{}.jpg"
HEADERS = {"User-Agent": "Mozilla/5.0 (card picture mirror)"}
# The game's card size and JPEG quality (mod-card-pictures.js, mod-maker/edopro.js).
SIZE = (288, 420)
QUALITY = 90
# The mods' own card IDs start here; no real card has a picture above it.
FIRST_MOD_ID = 191_000_000
# YGOPRODeck blocks addresses that ask for very many pictures a second.
PICTURES_PER_SECOND = 8
DOWNLOADERS = 6
ATTEMPTS = 3
TIMEOUT_SECONDS = 60
# Cloudflare Pages takes 20,000 files per site; the Maker itself has under 200.
MOST_PICTURES = 19_500
# Fewer than this means the folder is not the full set, and players would lose pictures.
FEWEST_PICTURES = 11_000


def read_url(url: str) -> bytes:
    """Return the body of a public address."""
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        return response.read()


def listed_ids() -> list[int]:
    """Return the ID of every card and artwork YGOPRODeck or the Maker lists."""
    cards = json.loads(read_url(CARD_LIST))["data"]
    ids = {picture["id"] for card in cards for picture in card["card_images"]}
    ids.update(row[0] for row in json.loads(MAKER_CARDS.read_text("utf-8")))
    return sorted(number for number in ids if 0 < number < FIRST_MOD_ID)


def card_sized(raw: bytes) -> bytes:
    """Return the picture as a JPEG at the game's card size."""
    out = io.BytesIO()
    with Image.open(io.BytesIO(raw)) as picture:
        scaled = picture.convert("RGB").resize(SIZE, Image.Resampling.LANCZOS)
    scaled.save(out, "JPEG", quality=QUALITY, optimize=True)
    return out.getvalue()


class Pace:
    """Spaces the downloaders' requests evenly."""

    def __init__(self, per_second: float) -> None:
        self.gap = 1 / per_second
        self.next = 0.0
        self.lock = threading.Lock()

    def wait(self) -> None:
        """Sleep until this caller's turn."""
        with self.lock:
            turn = max(time.monotonic(), self.next)
            self.next = turn + self.gap
        time.sleep(max(0.0, turn - time.monotonic()))


def download(
    card_id: int,
    folder: Path,
    pace: Pace,
    convert: Callable[[bytes], bytes] = card_sized,
    suffix: str = ".jpg",
) -> str:
    """Store one converted picture; return "ok", "missing" or why it failed."""
    problem = ""
    for _ in range(ATTEMPTS):
        pace.wait()
        try:
            data = convert(read_url(PICTURE.format(card_id)))
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return "missing"
            # Refused: more requests would only prolong the block.
            if error.code in (403, 429):
                raise
            problem = str(error)
        except OSError as error:
            problem = str(error)
        else:
            part = folder / f"{card_id}.part"
            part.write_bytes(data)
            part.replace(folder / f"{card_id}{suffix}")
            return "ok"
    return problem


def fetch(folder: Path) -> int:
    """Download the pictures the folder lacks; return the exit code."""
    ids = listed_ids()
    if len(ids) > MOST_PICTURES:
        sys.exit(f"{len(ids)} pictures are more than one Pages site takes.")
    folder.mkdir(parents=True, exist_ok=True)
    wanted = [n for n in ids if not (folder / f"{n}.jpg").exists()]
    print(f"{len(ids)} pictures listed, {len(wanted)} to download", flush=True)
    pace = Pace(PICTURES_PER_SECOND)
    counts = {"ok": 0, "missing": 0, "failed": 0}
    with ThreadPoolExecutor(DOWNLOADERS) as pool:
        jobs = [pool.submit(download, n, folder, pace) for n in wanted]
        try:
            for done, job in enumerate(jobs, 1):
                result = job.result()
                counts[result if result in counts else "failed"] += 1
                if done % 500 == 0:
                    print(done, counts, flush=True)
        except urllib.error.HTTPError as error:
            pool.shutdown(cancel_futures=True)
            sys.exit(f"YGOPRODeck refused ({error}). Try again in some hours.")
    print("Done:", counts)
    return 1 if counts["failed"] else 0


def check(folder: Path) -> int:
    """Say whether the folder is complete enough to deploy; return the exit code."""
    pictures = list(folder.glob("*.jpg")) if folder.is_dir() else []
    empty = [p.name for p in pictures if not p.stat().st_size]
    print(f"{len(pictures)} pictures, {len(empty)} empty")
    if empty or not FEWEST_PICTURES <= len(pictures) <= MOST_PICTURES:
        print("Do not deploy the site with this folder: run fetch first.")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("action", choices=("fetch", "check"))
    parser.add_argument("folder", type=Path)
    options = parser.parse_args()
    action = fetch if options.action == "fetch" else check
    return action(options.folder)


if __name__ == "__main__":
    sys.exit(main())
