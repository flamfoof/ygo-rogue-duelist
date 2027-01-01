"""The Hourfae cards (assets/data/hourfae-cards.json): the turn-reversal set of Draft Onslaught.

They exist only in three-seat Draft rooms, so they are kept out of custom_cards.py, whose cards the solo campaign, its
shops and the randomizer draw from. Used by the build (build_android.py, card_scripts.py) and make_hourfae_card_art.py.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_DATA = json.loads((ROOT / "assets/data/hourfae-cards.json").read_text(encoding="utf8"))
CARDS = _DATA["cards"]
TOKENS = _DATA["tokens"]
ALL = CARDS + TOKENS
# The mode's own booster. The campaign never sees it: only the rooms Worker and the client read it.
PACK = _DATA["pack"]
