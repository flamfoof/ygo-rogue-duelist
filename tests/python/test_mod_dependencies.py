"""A mod can change and fuse the relics of a mod it requires, which loads first (user, 2027-01-01)."""

import copy

import approved_relics
import content
import mod_hooks
import relic_fusions

BASE_RELIC = "base_mod_feather"
FUSED_RELIC = "built_on_storm"
BLOCKS = [{"when": {"k": "standby"}, "do": [{"k": "draw", "n": 1}]}]
ENTRIES = [
    {
        "mod": "Base",
        "data": {
            "add": [
                {"key": BASE_RELIC, "name": "Feather", "price": 90, "blocks": BLOCKS}
            ]
        },
    },
    {
        "mod": "Built on Base",
        "data": {
            "change": {
                BASE_RELIC: {
                    "name": "New Feather",
                    "price": 50,
                    "blocks": BLOCKS,
                    "replace": True,
                }
            },
            "add": [
                {
                    "key": FUSED_RELIC,
                    "name": "Storm",
                    "fused_from": [BASE_RELIC, "ankh"],
                    "blocks": BLOCKS,
                }
            ],
        },
    },
]


# What loading mod relics writes to: copies stand in for these, so the other tests see the game's own.
STORES = (
    (content, ("ARTIFACTS", "ART_INFO")),
    (
        mod_hooks,
        (
            "MOD_RELICS",
            "MOD_FUSIONS",
            "MOD_RELIC_NO_ART",
            "RELIC_LUA",
            "RELIC_BLOCKS",
            "CHANGED_RELICS",
            "REPLACED_RELICS",
        ),
    ),
    (relic_fusions, ("RECIPES", "NEEDED", "ORDER", "KEYS")),
    (approved_relics, ("REPLACED",)),
)


def test_a_required_mods_relic_can_be_changed_and_fused(monkeypatch):
    for module, names in STORES:
        for name in names:
            monkeypatch.setattr(module, name, copy.copy(getattr(module, name)))
    monkeypatch.setattr(mod_hooks, "_relic_entries", ENTRIES)
    monkeypatch.setattr(mod_hooks, "problems", [])
    mod_hooks.relics_reloaded(content)
    assert mod_hooks.problems == []
    name, price, _ = content.ARTIFACTS[BASE_RELIC]
    assert (name, price) == ("New Feather", 50)
    assert set(relic_fusions.RECIPES[FUSED_RELIC]) == {BASE_RELIC, "ankh"}
