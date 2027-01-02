// Wording of the duel log's lines about activations and lost LP (user, 2026-12-25, UI idea 39.2): who did it, and "lose"
// instead of "take". Lines start with "You" or "Opponent"; the other seat of an online duel reads them swapped
// (tag-duel.js LOG_SIDES), and duel-log-ui.js colours them. Used by engine.js and duel.js.

/** "You activate X." for the player's (0) card, "Opponent activates X." for the other side's. */
export const activationLine = (player, name) =>
  player === 0 ? `You activate ${name}.` : `Opponent activates ${name}.`;

/** "Your X was negated." when the activation or the effect of the player's (0) card is negated, "Opponent’s X ..." else. */
export const negationLine = (player, name) =>
  `${player === 0 ? "Your" : "Opponent’s"} ${name} was negated.`;

/** "You lose 1700 LP · Warrior Dai Grepher attacks directly"; cause may be "". */
export const lossLine = (player, amount, cause) =>
  `${player === 0 ? "You lose" : "Opponent loses"} ${amount} LP${cause ? ` · ${cause}` : ""}`;

/** The cause of battle damage; target is "" for a direct attack. */
export const battleCause = (attacker, target) =>
  target
    ? `Battle: ${attacker} against ${target}`
    : `${attacker} attacks directly`;

/** "You attack Kuriboh with Dark Magician." or "Opponent attacks directly with X."; target is "" for a direct attack. */
export const attackLine = (player, attacker, target) => {
  const verb = player === 0 ? "You attack" : "Opponent attacks";
  return target
    ? `${verb} ${target} with ${attacker}.`
    : `${verb} directly with ${attacker}.`;
};

// What lossLine writes, taken apart again. Three-player duels put a player's name in place of "Opponent".
const LOSS = /^(You lose|.+? loses) [\d,.]+ LP/;

// What a line is about, for the duel log's filters. The first match counts: an activated card may be named after a
// Summon or an attack. Everything else is something an effect did.
const LINE_KINDS = [
  ["effect", / activates? /],
  ["summon", / (Normal|Tribute|Special|Flip) Summons? /],
  ["attack", / attacks? .*with | destroyed by battle$/],
  ["life", / (pays?|recovers?) [\d,.]+ LP\.$/],
];
/** "life", "effect", "summon" or "attack". */
export const lineKind = (line) =>
  LOSS.test(line)
    ? "life"
    : LINE_KINDS.find(([, form]) => form.test(line))?.[0] || "effect";

/** The part of a line that says what was lost, or "" when it is another line. */
export const lossPart = (line) => LOSS.exec(line)?.[0] || "";
/** True when a cause (battleCause) is an attack. */
export const isBattleCause = (cause) =>
  cause.startsWith("Battle: ") || cause.endsWith(" attacks directly");
