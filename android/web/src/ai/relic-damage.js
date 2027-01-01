// What relics and curses do to damage and healing, for either seat (user, 2026-12-30: with Millennium Puzzlebox the CPU
// also plays the player's Duels, so it must know which side owns what). Pure functions over e.aiModifiers: `activeRelics`
// holds each seat's relics, while curses always belong to the player's seat. The numbers mirror the relic scripts
// (game/relics/passives.py and approved_relic_effects.py); smart_policy.js adds what the cards on the field change.

// The seat that carries the curses, and the Challenge Level from which they are amplified.
const PLAYER_SEAT = 0;
const AMPLIFIED_LEVEL = 2;
const HALF = 0.5;
const HALF_MORE = 1.5;
// Retribution Ward lowers each effect damage its owner takes by this much.
const WARD_REDUCTION = 400;
// Damage a relic adds each time its owner's effects damage the opponent: Damage Echo and Scorched Hourglass.
const EFFECT_DAMAGE_ECHOES = { static_coil: 200, scorched_hourglass: 500 };

/** How many copies of relic `key` a seat owns. */
export function relicCopies(modifiers, seat, key) {
  return (modifiers?.activeRelics?.[seat] || []).filter((x) => x === key)
    .length;
}

/** How many times the player's seat carries `curse`. */
export function curseCopies(modifiers, curse) {
  return (modifiers?.activeCurses || []).filter((x) => x === curse).length;
}

/** True from the Challenge Level that amplifies curses. */
export function cursesAmplified(modifiers) {
  return (modifiers?.challengeLevel ?? 0) >= AMPLIFIED_LEVEL;
}

/** Reversed Duel (either owner): battle damage hits the other player, except from direct attacks. */
export function battlesReversed(modifiers) {
  return [0, 1].some((seat) =>
    relicCopies(modifiers, seat, "cursed_reversed_duel"),
  );
}

/** Kamikaze Attack: this seat's attackers are Tributed and burn for their ATK instead of battling. */
export function attacksBurn(modifiers, seat) {
  return relicCopies(modifiers, seat, "cursed_kamikaze_attack") > 0;
}

/** Battle damage `defender` takes for `raw`, after every relic and curse of both seats. */
export function battleHit(modifiers, raw, defender) {
  const attacker = 1 - defender,
    hit = Math.max(0, raw),
    copies = (seat, key) => relicCopies(modifiers, seat, key);
  // Scorching Strikes replaces the battle damage with half of it as effect damage, before anything else changes it.
  if (copies(attacker, "cursed_scorching_strikes"))
    return effectHit(modifiers, Math.floor(hit * HALF), defender, attacker);
  let factor =
    HALF_MORE **
      (copies(0, "cursed_duelists_wager") +
        copies(1, "cursed_duelists_wager") +
        copies(defender, "cursed_hollow_chalice") +
        copies(attacker, "battle_proficiency")) *
    HALF **
      (copies(0, "cursed_defense_proficiency") +
        copies(1, "cursed_defense_proficiency") +
        copies(defender, "retribution_ward"));
  const amplified = cursesAmplified(modifiers);
  if (defender === PLAYER_SEAT)
    factor *= (amplified ? 2 : HALF_MORE) ** curseCopies(modifiers, "exposed");
  else factor /= (amplified ? 3 : 2) ** curseCopies(modifiers, "mercy");
  return Math.floor(hit * factor);
}

/** Effect damage `victim` takes for `raw` inflicted by `source`, echoes included, before any reversal into LP gain. */
export function effectHit(modifiers, raw, victim, source = 1 - victim) {
  const copies = (seat, key) => relicCopies(modifiers, seat, key),
    reduction =
      (modifiers?.statRelics?.[victim] || [])
        .filter((entry) => entry.effect === "reduce")
        .reduce((sum, entry) => sum + (entry.amount || 0), 0) +
      WARD_REDUCTION * copies(victim, "retribution_ward"),
    fromOpponent = source !== victim;
  let factor =
    HALF_MORE **
      (copies(victim, "cursed_hollow_chalice") +
        (fromOpponent ? copies(source, "burn_proficiency") : 0)) *
    HALF ** copies(victim, "cursed_defense_proficiency");
  const vests =
    victim === PLAYER_SEAT ? 0 : curseCopies(modifiers, "fireproof_vest");
  if (vests) factor *= cursesAmplified(modifiers) ? 0 : HALF ** vests;
  const hit = (amount) => Math.floor(Math.max(0, amount - reduction) * factor),
    dealt = hit(raw);
  if (dealt <= 0 || !fromOpponent) return dealt;
  return Object.entries(EFFECT_DAMAGE_ECHOES).reduce(
    (sum, [key, amount]) => sum + copies(source, key) * hit(amount),
    dealt,
  );
}

/** The share of an LP gain `seat` really gets: Withered Hope and Undying Legion shrink it, Zombie's Bargain stops it. */
export function healShare(modifiers, seat) {
  if (relicCopies(modifiers, seat, "cursed_zombies_bargain")) return 0;
  const hopeless =
    seat === PLAYER_SEAT ? curseCopies(modifiers, "no_recovery") : 0;
  if (hopeless && cursesAmplified(modifiers)) return 0;
  return HALF ** (hopeless + relicCopies(modifiers, seat, "undying_legion"));
}
