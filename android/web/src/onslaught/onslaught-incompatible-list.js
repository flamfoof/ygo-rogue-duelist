// What a duel of three or four players cannot play: { id, name, reason, mod }, `mod` for what a mod adds. Data only, so
// that the rooms Worker can read it too. Shown by onslaught-incompatible.js.

const EXPANDED = "Rogue Duelist Expanded";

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
  // Their scripts decide once, when the duel starts, which side they belong to, but here players change sides. The
  // rooms Worker leaves them all out (draft-mods.mjs worldFor), so this one row stands for every mod's.
  {
    id: "mods",
    name: "All relics from mods",
    reason:
      "They would act for the wrong player when the players change places.",
  },
];

export const INCOMPATIBLE_CARDS = [
  {
    id: 56460688,
    name: "Different Dimension Gate",
    reason: "Returns a monster to a player who may be sitting out.",
  },
  {
    id: 41613948,
    name: "Destiny HERO - Doom Lord",
    reason: "Returns a monster to a player who may be sitting out.",
    mod: EXPANDED,
  },
  {
    id: 23846921,
    name: "Arcana Force XXI - The World",
    reason: "Skips a whole turn, which the order of the players cannot follow.",
    mod: EXPANDED,
  },
];
