// CPU Stats reset when a deck changes tier (user, 2026-12-27: "whenever a deck goes from one tier to another reset that
// tiers stats"). The stored counts are per opponent and tier, not per deck, so an opponent's numbers in the tier its deck
// moved into still held the old deck's duels. The Worker deletes each listed opponent's counts in that tier once
// (GlobalStats constructor, marker 'migration:cpu-resets' lists the ids already done), at deploy: the stats Worker is
// deployed before the clients of the release that makes the move, so counting starts again with the new deck.
//
// Add an entry for every tier move, with a new id (date of the move, opponent, tier): never change or reuse an id.
// tests/js/cpu_resets_cover_tier_moves.test.mjs fails when a move in assets/data/tier-moves-*.json has none.
// `skipped`: moves that never reached players, so there is nothing to reset.
export const resets = [
  { id: "2026-12-27:39:t2", opponent: 39, tier: 2 }, // Roland, Tier 1 -> 2
  { id: "2026-12-27:40:t2", opponent: 40, tier: 2 }, // Arthur Hawkins, Tier 1 -> 2
  { id: "2026-12-27:55:t1", opponent: 55, tier: 1 }, // Princess Adena, Tier 2 -> 1
  { id: "2026-12-27:74:t2", opponent: 74, tier: 2 }, // Seeker, Tier 3 -> 2
  { id: "2026-12-27:75:t2", opponent: 75, tier: 2 }, // Obelisk the Tormentor, Tier 1 -> 2
  { id: "2026-12-27:77:t1", opponent: 77, tier: 1 }, // Darkbishop Archfiend, Tier 2 -> 1
  { id: "2026-12-27:78:t2", opponent: 78, tier: 2 }, // Kisara, Tier 1 -> 2
  { id: "2026-12-27:83:t2", opponent: 83, tier: 2 }, // Mokuba Kaiba, Tier 3 -> 2
  { id: "2026-12-27:123:t1", opponent: 123, tier: 1 }, // Sergei Ivanoff, Tier 2 -> 1
  { id: "2026-12-27:123:t2", opponent: 123, tier: 2 }, // Sergei Ivanoff, Tier 3 -> 2
  { id: "2026-12-27:134:t1", opponent: 134, tier: 1 }, // The Vagabond, Tier 2 -> 1
  { id: "2026-12-27:213:t2", opponent: 213, tier: 2 }, // Ryou Bakura, Tier 1 -> 2
  { id: "2026-12-27:224:t2", opponent: 224, tier: 2 }, // Orichalcos Soldier, Tier 3 -> 2
  { id: "2026-12-27:339:t2", opponent: 339, tier: 2 }, // Dinosaur Extinction Event, Tier 3 -> 2
  { id: "2026-12-27:352:t2", opponent: 352, tier: 2 }, // Manawyddan fab Llyr, Tier 3 -> 2
  { id: "2026-12-27:358:t2", opponent: 358, tier: 2 }, // Nitemare, Tier 3 -> 2
  { id: "2026-12-27:361:t2", opponent: 361, tier: 2 }, // People Running About, Tier 1 -> 2
  { id: "2026-12-27:368:t2", opponent: 368, tier: 2 }, // Ushio, Tier 1 -> 2
  { id: "2026-12-27:371:t2", opponent: 371, tier: 2 }, // Villager 3, Tier 1 -> 2
  { id: "2026-12-27:229:t3", opponent: 229, tier: 3 }, // Bone Tower, Tier 2 -> 3
  { id: "2026-12-27:57:t3", opponent: 57, tier: 3 }, // Aknadin, Tier 2 -> 3
  { id: "2026-12-25:333:t2", opponent: 333, tier: 2 }, // A Peculiar Trio, Tier 1 -> 2
  { id: "2026-12-25:337:t3", opponent: 337, tier: 3 }, // Darknite, Tier 2 -> 3
  { id: "2026-12-25:351:t3", opponent: 351, tier: 3 }, // Mage Soldier, Tier 2 -> 3
  { id: "2026-12-25:349:t1", opponent: 349, tier: 1 }, // Knights of Jackal, Tier 2 -> 1
  { id: "2026-12-25:365:t1", opponent: 365, tier: 1 }, // Sebek, Tier 2 -> 1
  { id: "2026-12-28:417:t2", opponent: 417, tier: 2 }, // Warashibe, Tier 1 -> 2
  { id: "2026-12-28:405:t3", opponent: 405, tier: 3 }, // Kurijada, Tier 2 -> 3
  { id: "2026-12-29:356:t2", opponent: 356, tier: 2 }, // Neku, Tier 1 -> 2
  { id: "2026-12-29:394:t2", opponent: 394, tier: 2 }, // Continuous Bomber, Tier 1 -> 2
];

export const skipped = [
  {
    opponent: 210,
    tier: 3,
    why: "Dox moved to Tier 3 and back to Tier 2 the same day, before any release",
  },
];
