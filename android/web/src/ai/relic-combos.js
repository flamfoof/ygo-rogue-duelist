// Plays a relic makes possible or far better, for whichever seat owns it: smart_policy.js activation() asks here after its
// own card rules. Coin and dice cards under Second Coin Toss (its owner chooses every result), Field Spells under the
// relics that need one face-up, and the hand size limit relics change.
import { relicCopies } from "./relic-damage.js";
import { relicRule } from "./relic-play.js";

const TYPE_FIELD_SPELL = 0x80002,
  FIELD_ZONE = 5;
const DEFAULT_HAND_LIMIT = 6;
// How each relic changes its owner's hand size limit; the ones in HAND_LIMIT_SET replace it.
const HAND_LIMIT_CHANGE = {
  deep_pockets: 3,
  mass_grave: -2,
  cursed_empty_hand_pact: -2,
  cursed_crowded_crypt: -4,
};
const HAND_LIMIT_SET = { endless_archive: 8, cursed_starving_library: 3 };
// Activation scores: duel.js plays 80 and up by score, above any order of the hand.
const SURE_SWEEP = 110,
  SURE_DRAW = 100,
  SURE_REMOVAL = 95,
  SURE_BURN = 85,
  FIELD_SPELL = 105;
const CUP_OF_ACE_DECK = 3; // cards the Deck needs before drawing 2
const FIRE_DARTS_BURN = 1800; // three sixes
const GATLING_HITS = 3; // three heads destroy three monsters, ours too when they have fewer
// Relics that pay for a face-up Field Spell of their owner.
const FIELD_RELICS = ["cursed_anime_rule_3", "duelist_kingdom_rules"];

/** The number of cards `seat` keeps at its End Phase. */
export function handSizeLimit(mods, seat) {
  const owned = (key) => relicCopies(mods, seat, key) > 0;
  let limit = DEFAULT_HAND_LIMIT;
  for (const [key, size] of Object.entries(HAND_LIMIT_SET))
    if (owned(key)) limit = size;
  for (const [key, change] of Object.entries(HAND_LIMIT_CHANGE))
    if (owned(key)) limit += change;
  return Math.max(0, limit);
}

/** True when `seat` chooses its coin and dice results (Second Coin Toss). */
export const choosesRolls = (mods, seat) =>
  relicCopies(mods, seat, "second_coin_toss") > 0;

// What a coin or dice card is worth when every result is the best one, or null for any other card.
function sureRoll(name, board) {
  const { theirMonsters, theirBackrow, theirLp, deck, burn } = board;
  switch (name) {
    case "Cup of Ace":
      return deck >= CUP_OF_ACE_DECK ? SURE_DRAW : null;
    case "Sand Gambler":
    case "Gambler of Legend":
    case "Time Wizard":
    case "Dark Master - Zorc":
      return theirMonsters ? SURE_SWEEP : null;
    case "Gatling Dragon":
      return theirMonsters >= GATLING_HITS ? SURE_SWEEP : null;
    case "Barrel Dragon":
      return theirMonsters ? SURE_REMOVAL : null;
    case "Blowback Dragon":
      return theirMonsters + theirBackrow ? SURE_REMOVAL : null;
    case "Dicephoon":
      return theirBackrow ? SURE_REMOVAL : null;
    case "Fire Darts": {
      const damage = burn(FIRE_DARTS_BURN);
      return damage >= theirLp ? SURE_SWEEP : damage > 0 ? SURE_BURN : null;
    }
    default:
      return null;
  }
}

/**
 * The score a relic of `p` gives to activating the card `name` of type `type` in its own Main Phase, or null.
 * `board`: { theirMonsters, theirBackrow, theirLp, deck, burn(raw), ownFieldSpell }.
 */
export function relicActivation(e, p, { name, type }, board) {
  if (!relicRule(e, p, "relicCombos")) return null;
  const mods = e.aiModifiers;
  if (
    (type & TYPE_FIELD_SPELL) === TYPE_FIELD_SPELL &&
    !board.ownFieldSpell &&
    FIELD_RELICS.some((key) => relicCopies(mods, p, key))
  )
    return FIELD_SPELL;
  return choosesRolls(mods, p) ? sureRoll(name, board) : null;
}

/** The face-up Field Spell among `backrow`, if any. */
export const fieldSpellOf = (backrow) =>
  backrow.find((c) => c && c.sequence === FIELD_ZONE && c.position & 0x5);
