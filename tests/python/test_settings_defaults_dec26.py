"""Dec 26 (UI ideas 78.3 and 79.3): the defaults Settings marks changes against, and the levels a mute remembers."""

import json

import storage


def test_defaults_ignore_the_saved_settings(save_dir):
    (save_dir / "settings.json").write_text(json.dumps({"music": 7, "textSize": 140}))
    assert storage.settings()["music"] == 7
    defaults = storage.default_settings()
    assert defaults["music"] == 40
    assert defaults["textSize"] == 100
    (save_dir / "settings.json").unlink()
    assert storage.settings() == defaults


def test_muted_lines_remember_their_level(save_dir):
    saved = {"music": 0, "unmuteMusic": 65, "menu": 0, "unmuteMenu": 500}
    (save_dir / "settings.json").write_text(json.dumps(saved))
    settings = storage.settings()
    assert settings["music"] == 0
    assert settings["unmuteMusic"] == 65
    assert settings["unmuteMenu"] == 100
    assert settings["unmuteVoice"] == 30


def test_card_style_keeps_only_known_styles(save_dir):
    for saved, kept in {
        "rush": "rush",
        "anime": "anime",
        "neon": "standard",
    }.items():
        (save_dir / "settings.json").write_text(json.dumps({"cardStyle": saved}))
        assert storage.settings()["cardStyle"] == kept
