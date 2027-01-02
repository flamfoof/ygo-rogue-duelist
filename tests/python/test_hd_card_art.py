"""HD card art: the packs tools/hd_card_art.py makes, and the Android app's downloader (HdCardArt.java)."""

import json
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))

import hd_card_art  # noqa: E402

JAVA_SOURCES = ROOT / "android/src/com/shadowrun/game"
JDKS = sorted((ROOT / "dependencies/android/jdk").glob("jdk-*"))


@pytest.fixture
def folders(tmp_path, monkeypatch):
    """A folder of three made-up pictures, an empty one for packs, and an own manifest."""
    monkeypatch.setattr(hd_card_art, "MANIFEST", tmp_path / "hd-card-art.json")
    monkeypatch.setattr(hd_card_art, "PACK_BYTES", 1500)
    pictures = tmp_path / "pictures"
    pictures.mkdir()
    for card_id in (10000, 483, 2511):
        (pictures / f"{card_id}.webp").write_bytes(bytes([card_id % 251]) * 1000)
    return pictures, tmp_path / "packs"


def manifest() -> dict:
    return json.loads(hd_card_art.MANIFEST.read_text("utf-8"))


def test_packs_match_the_list_the_game_ships(folders):
    pictures, packs = folders
    assert hd_card_art.pack(pictures, packs) == 0
    rows = manifest()["packs"]
    assert [row["ids"] for row in rows] == [[483, 2511], [10000]]
    assert [row["bytes"] for row in rows] == [
        (packs / row["name"]).stat().st_size for row in rows
    ]
    with zipfile.ZipFile(packs / rows[0]["name"]) as archive:
        assert archive.namelist() == ["483.webp", "2511.webp"]
    assert hd_card_art.check(packs) == 0


def test_new_cards_go_into_new_packs(folders):
    pictures, packs = folders
    hd_card_art.pack(pictures, packs)
    before = manifest()["packs"]
    (pictures / "777.webp").write_bytes(b"new" * 300)
    hd_card_art.pack(pictures, packs)
    after = manifest()["packs"]
    assert after[: len(before)] == before
    assert [row["ids"] for row in after[len(before) :]] == [[777]]


def test_check_finds_a_changed_pack(folders):
    pictures, packs = folders
    hd_card_art.pack(pictures, packs)
    (packs / "hd-cards-001.zip").write_bytes(b"other")
    assert hd_card_art.check(packs) == 1


@pytest.mark.skipif(not JDKS, reason="needs the Android build's JDK")
def test_android_downloader(tmp_path):
    sources = [
        *(
            JAVA_SOURCES / f"{name}.java"
            for name in ("HdCardArt", "UpdateDownload", "UpdatePolicy")
        ),
        ROOT / "tests/python/fixtures/HdCardArtTest.java",
    ]
    tools = JDKS[-1] / "bin"
    subprocess.run(
        [tools / "javac.exe", "-encoding", "UTF-8", "-d", tmp_path, *sources],
        check=True,
    )
    answer = subprocess.run(
        [tools / "java.exe", "-cp", tmp_path, "com.shadowrun.game.HdCardArtTest"],
        capture_output=True,
        text=True,
    )
    assert "PASS HD card art" in answer.stdout, answer.stderr
