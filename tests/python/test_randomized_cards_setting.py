"""Settings > Gameplay > Randomized Cards (user, 2026-12-30): switched off, single player gets no new randomized cards."""

import json
import random

import approved_relics
import campaign
import campaign_expansion
import pytest
import random_cards
import storage


@pytest.fixture
def switched_off():
    (storage.ROOT / "settings.json").write_text(json.dumps({"randomizedCards": False}))


def new_run(**fields):
    run = campaign.new_run(0, random.Random(1))
    run.update(fields)
    return run


def test_on_by_default():
    assert storage.default_settings()["randomizedCards"] is True
    assert random_cards.allowed(new_run())


def test_no_relic_of_randomized_cards_is_offered(switched_off):
    run = new_run()
    assert not random_cards.allowed(run)
    assert not campaign_expansion.shop_relic_eligible(run, "absolute_random")
    assert not campaign_expansion.shop_relic_eligible(run, "chimera_cards")
    for key in ("cursed_corrupted_ink", "cursed_mystery_party"):
        assert not approved_relics.eligible(run, key)


def test_other_relics_and_tag_duels_are_untouched(switched_off):
    assert campaign_expansion.shop_relic_eligible(new_run(), "satchel")
    assert random_cards.allowed(new_run(history_mode="tag"))


def random_pack_shops(run):
    """How many of 30 freshly stocked shops sell a Random Pack."""
    found = 0
    for seed in range(30):
        campaign.restock(run, random.Random(seed))
        found += any(item["id"] == random_cards.RANDOM_PACK for item in run["shop"])
    return found


def test_shops_normally_stock_random_packs():
    assert random_pack_shops(new_run()) > 0


def test_shops_stock_none_when_switched_off(switched_off):
    assert random_pack_shops(new_run()) == 0
