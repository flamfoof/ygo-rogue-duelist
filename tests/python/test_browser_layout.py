"""The campaign runs in the browser from other paths than here: assets/data is /game/data there (game_path.DATA). Code that
names assets/data itself works in every other test and fails on the website (Draft Onslaught's relics, 2026-12-30).
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ONE_RELIC_EACH = """
import json, sys
sys.path.insert(0, "game")
import game_path; game_path.install()
import draft_relics
relic = draft_relics.offers()[0]["key"]
deck = {"main": [], "extra": []}
setup = draft_relics.onslaught_setup(
    {"relics": [[relic]] * 3, "characters": [0, 1, 2], "decks": [deck] * 3, "seed": 1}
)
print(json.dumps(len(setup["scripts"])))
"""


def test_three_player_relics_load_from_the_browsers_paths(tmp_path):
    shutil.copytree(
        ROOT / "game",
        tmp_path / "game",
        ignore=shutil.ignore_patterns("__pycache__"),
    )
    (tmp_path / "data").mkdir()
    for source in (ROOT / "assets/data").glob("*.json"):
        shutil.copy(source, tmp_path / "data")
    shutil.copytree(ROOT / "assets/data/decks", tmp_path / "data/decks")
    result = subprocess.run(
        [sys.executable, "-B", "-c", ONE_RELIC_EACH],
        cwd=tmp_path,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert json.loads(result.stdout) == 3


ASK_FOR_SETUP = """
import json, sys
sys.path.insert(0, "game")
import game_path; game_path.install()
import draft_relics, mobile_backend
relic = draft_relics.offers()[0]["key"]
deck = {"main": [], "extra": []}
counts = []
for players in (3, 4):
    value = {"relics": [[relic]] * players, "characters": list(range(players)),
             "decks": [deck] * players, "seed": 1}
    request = json.dumps({"action": "draft-duel-setup", "value": value})
    counts.append(len(json.loads(mobile_backend.dispatch(request))["result"]["scripts"]))
print(json.dumps(counts))
"""


def test_the_app_gets_a_relic_script_for_each_of_three_or_four_players():
    result = subprocess.run(
        [sys.executable, "-B", "-c", ASK_FOR_SETUP],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert json.loads(result.stdout) == [3, 4]
