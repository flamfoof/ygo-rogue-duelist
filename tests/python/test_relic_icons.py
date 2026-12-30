"""The small relic pictures for icon rows (tools/build_android.py write_relic_icons, 2026-12-30)."""

from PIL import Image

import build_android


def test_icons_are_small_and_follow_the_relic_pictures(tmp_path):
    relics, icons = tmp_path / "relics", tmp_path / "icons"
    relics.mkdir()
    Image.new("RGBA", (500, 500), (255, 0, 0, 90)).save(relics / "Lucky Coin.png")
    Image.new("RGB", (512, 500), "blue").save(relics / "7.jpg")
    (relics / "Gun.svg").write_text("<svg/>")
    build_android.write_relic_icons(relics, icons)
    assert {p.name for p in icons.iterdir()} == {"Lucky Coin.png.webp", "7.jpg.webp"}
    with Image.open(icons / "Lucky Coin.png.webp") as icon:
        assert max(icon.size) == build_android.RELIC_ICON_PX and icon.mode == "RGBA"
    (relics / "7.jpg").unlink()
    build_android.write_relic_icons(relics, icons)
    assert {p.name for p in icons.iterdir()} == {"Lucky Coin.png.webp"}
