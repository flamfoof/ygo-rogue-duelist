"""Player reports of 2026-12-30: Deal with the Devil offers no banished shadow relic, Jin Trio works only for the relic's
owner, and both halves of Bonz Voyage's text say everything the relic does."""

import approved_relic_effects
import approved_relics
import relics_dec24b
import relics_dec26

BONZ_VOYAGE = "cursed_bonz_voyage"


def test_deal_with_the_devil_leaves_out_banished_shadow_relics(monkeypatch):
    run = {"artifacts": ["deal_with_the_devil"], "relic_banishes": []}
    monkeypatch.setattr("cursed_relics.team_eligible", lambda run, key: True)
    offered = relics_dec24b.shadow_pool(run)
    banished = offered[0]
    run["relic_banishes"] = [banished]
    run["relic_locks"] = [banished, offered[1]]
    assert relics_dec24b.shadow_pool(run) == offered[1:]
    assert relics_dec24b.locked_shadow_relics(run) == [offered[1]]


def test_jin_trio_works_only_while_its_owner_controls_the_card():
    effects = 3  # the attack, the negation and the Special Summon
    for fused in (False, True):
        script = approved_relic_effects.jin_trio(fused)
        assert script.count("IsControler(0)") == effects


def test_bonz_voyage_shows_its_whole_text_in_two_halves():
    text = next(row for row in relics_dec26.CURSED if row[1] == "bonz_voyage")
    assert " ".join(approved_relics.CURSED_PARTS[BONZ_VOYAGE]) in text
