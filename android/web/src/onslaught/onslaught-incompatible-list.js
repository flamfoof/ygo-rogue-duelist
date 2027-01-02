// What a duel of three or four players cannot play: { id, name, reason, mod }, `mod` for what a mod adds. Data only, so
// that the rooms Worker can read it too. Shown by onslaught-incompatible.js.

export const INCOMPATIBLE_RELICS = [
  {
    id: "eye",
    name: "Millennium Eye",
    reason: "Sets the opening hand, which is dealt differently here.",
  },
  {
    id: "rulebook",
    name: "Broke Man's Rulebook",
    reason: "Sets the opening hand, which is dealt differently here.",
  },
];

export const INCOMPATIBLE_CARDS = [
  {
    id: 56460688,
    name: "Different Dimension Gate",
    reason: "Returns a monster to a player who may be sitting out.",
  },
];
