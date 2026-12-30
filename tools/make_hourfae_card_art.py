"""Card pictures for the Hourfae, Draft Onslaught's turn-reversal cards (assets/data/hourfae-cards.json). Each one is a
real card's frame with the Hourfae's own art, name, text and stats, drawn by make_moth_lv_card_art.py's compose().

Usage: python tools/make_hourfae_card_art.py ART_FOLDER [OVERVIEW.jpg]
ART_FOLDER holds one square picture per card, named after it (vesperine-queen-of-the-lost-hour.png). Rebuilds every
assets/img/cards/<id>.jpg of the set, and with a second path also one picture showing them all.
"""

import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

from hourfae_cards import ALL
from make_moth_lv_card_art import CARDS as PICTURES
from make_moth_lv_card_art import box, compose

# Cards whose frame, Level stars and Attribute orb (or Spell/Trap icon) fit.
MONSTER_FRAMES = {
    ("LIGHT", 3): 61528025,  # Banisher of the Light
    ("LIGHT", 6): 72630549,  # Chaos Command Magician
    ("LIGHT", 8): 72443568,  # Silent Magician LV8
    ("WIND", 4): 90925163,  # Dancing Fairy
    ("DARK", 1): 40640057,  # Kuriboh
    ("DARK", 4): 51351302,  # A Man with Wdjat
    ("DARK", 7): 81480460,  # Barrel Dragon
}
SPELL_TRAP_FRAMES = {
    ("Spell Card", "Normal"): 49140998,  # A Feather of the Phoenix
    ("Spell Card", "Continuous"): 22796548,  # Archfiend's Oath
    ("Spell Card", "Field"): 87430998,  # Forest
    ("Trap Card", "Normal"): 41356845,  # Acid Trap Hole
    ("Trap Card", "Counter"): 53112492,  # Anti-Spell
}
# No Token is a Level 1 FIRE one: Clone Token's frame gets the orb of a FIRE monster of the same picture size.
TOKEN_FRAME, FIRE_MONSTER = 190000059, 48202661  # Clone Token, Aitsu
ORB = (0.836, 0.0425, 0.932, 0.109)
# Cut off each side of the art, only enough to lose a soft outermost edge.
ART_EDGE = 0.01
# Every finished card has this size, whatever its frame's was.
CARD_SIZE = (610, 889)
OVERVIEW_COLUMNS, OVERVIEW_SIZE = 6, (305, 444)


def art_file(folder, card):
    """The card's art: its name in lower case with dashes, without other punctuation."""
    words = re.sub(r"[^a-z -]", "", card["name"].lower())
    return folder / (re.sub(r"[ -]+", "-", words) + ".png")


def illustration(path):
    """The art without its outer edge."""
    art = Image.open(path).convert("RGB")
    edge = ART_EDGE
    return art.crop(box(*art.size, (edge, edge, 1 - edge, 1 - edge)))


def type_line(card):
    """The line above a monster's text, or None for a Spell or Trap."""
    if card["type"].startswith(("Spell", "Trap")):
        return None
    kind = card["type"].replace(" Monster", "").replace(" ", "/")
    return f"[{card['race']}/{kind}]"


def frame(card):
    """The picture of the card whose frame this one uses."""
    if card["type"] == "Token":
        donor = TOKEN_FRAME
    elif type_line(card) is None:
        donor = SPELL_TRAP_FRAMES[card["type"], card["race"]]
    else:
        donor = MONSTER_FRAMES[card["attribute"], card["level"]]
    picture = Image.open(PICTURES / f"{donor}.jpg").convert("RGB")
    return picture.resize(CARD_SIZE, Image.Resampling.LANCZOS)


def paint_orb(card_id):
    """Puts FIRE_MONSTER's Attribute orb on a finished picture."""
    path = PICTURES / f"{card_id}.jpg"
    picture = Image.open(path).convert("RGB")
    region = box(*picture.size, ORB)
    orb = Image.open(PICTURES / f"{FIRE_MONSTER}.jpg").convert("RGB").crop(region)
    round_mask = Image.new("L", orb.size)
    ImageDraw.Draw(round_mask).ellipse((0, 0, *orb.size), fill=255)
    picture.paste(orb, region[:2], round_mask)
    picture.save(path, format="JPEG", quality=90, optimize=True)


def overview(path):
    """One picture with every card of the set."""
    width, height = OVERVIEW_SIZE
    rows = -(-len(ALL) // OVERVIEW_COLUMNS)
    sheet = Image.new("RGB", (width * OVERVIEW_COLUMNS, height * rows))
    for i, card in enumerate(ALL):
        picture = Image.open(PICTURES / f"{card['id']}.jpg").convert("RGB")
        row, column = divmod(i, OVERVIEW_COLUMNS)
        sheet.paste(picture.resize(OVERVIEW_SIZE), (column * width, row * height))
    sheet.save(path, quality=90)


def main():
    """Makes every card, then the overview if a path for it was given."""
    folder = Path(sys.argv[1])
    for card in ALL:
        art = illustration(art_file(folder, card))
        compose(card["id"], card, frame(card), art, type_line(card))
        if card["type"] == "Token":
            paint_orb(card["id"])
    if len(sys.argv) > 2:
        overview(sys.argv[2])


if __name__ == "__main__":
    main()
