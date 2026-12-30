// Sacrifices Must Be Made (shadow relic, relics_dec26, 2026-12-26): as each End Phase ends the turn player sends 1 card they
// control to the GY, or loses. The CPU never ends its turn with an empty field while it can still put a card there,
// even a weak one (the user: "even if it means doing something like summoning an exodia piece or setting a normal
// spell"). duel.js auto() runs this after the CPU picked its move, so it only changes a move that would lose.
import { L, M, R, I, B } from "../engine/engine.js";

export const SACRIFICE_RELIC = "cursed_sacrifices_must_be_made";

// What puts a card on the field, cheapest first: a Set monster or Set Spell/Trap keeps the rest of the hand.
const IDLE_PLACES = [
  ["monster_sets", I.SELECT_MONSTER_SET],
  ["spell_sets", I.SELECT_SPELL_SET],
  ["summons", I.SELECT_SUMMON],
  ["special_summons", I.SELECT_SPECIAL_SUMMON],
];

// A lone monster with at least this ATK is worth a Set card from the hand: the Set card is sent to the GY in its place.
const WORTH_KEEPING_ATTACK = 1500;
const TRIBUTE_FREE_LEVEL = 4;
const PHASE_END = 0x200;
// What a Spell or Trap on the field counts as beside a monster's expendable() value: a small monster goes first.
const BACKROW_VALUE = 1200;
// Flag 9e2c9444 (Dec 28): our only monster went to the GY although a Spell stood beside it. The last one counts this much more.
const LAST_MONSTER_VALUE = 1000;

const relicOn = (duel) =>
  [0, 1].some((side) =>
    (duel.aiModifiers?.activeRelics?.[side] || []).includes(SACRIFICE_RELIC),
  );

const fieldCount = (duel, side) =>
  [L.MZONE, L.SZONE].reduce(
    (total, location) =>
      total + duel.query(side, location).filter((c) => c && c.code).length,
    0,
  );

// True when the only card on `side`'s field is a strong monster, which the relic would then take (Discord, Dec 27: the whole
// hand went into a Dark Magician that was sent to the GY the same turn).
function loneStrongMonster(duel, side) {
  if (fieldCount(duel, side) !== 1) return false;
  const monster = duel.query(side, L.MZONE).find((c) => c && c.code);
  return (monster?.attack ?? 0) >= WORTH_KEEPING_ATTACK;
}

// Sets a spare card without a Tribute (the Tribute could be the monster it protects), or null.
function setSpare(duel, m) {
  if (m.spell_sets?.length)
    return { type: R.SELECT_IDLECMD, action: I.SELECT_SPELL_SET, index: 0 };
  const index = (m.monster_sets || []).findIndex(
    (c) => (duel.data[c.code]?.level ?? 0) <= TRIBUTE_FREE_LEVEL,
  );
  return index < 0
    ? null
    : { type: R.SELECT_IDLECMD, action: I.SELECT_MONSTER_SET, index };
}

// True for the relic's own prompt: 1 card on the turn player's field, at the End Phase, with no card effect resolving.
const askedToSacrifice = (duel, m) =>
  m?.type === M.SELECT_CARD &&
  m.max === 1 &&
  duel.phase === PHASE_END &&
  duel.player === m.player &&
  !duel.resolvingChain &&
  relicOn(duel) &&
  m.selects.every(
    (c) => c.controller === m.player && [L.MZONE, L.SZONE].includes(c.location),
  );

/** The card the CPU gives up to the relic: the one it misses least. `expendable` rates a monster (higher: keep it). */
export function pickSacrifice(duel, m, decision, expendable) {
  if (!askedToSacrifice(duel, m)) return decision;
  const monsters = m.selects.filter((c) => c.location === L.MZONE).length;
  const cost = (c) =>
    c.location === L.MZONE
      ? expendable(duel.query(m.player, L.MZONE)[c.sequence] || c) +
        (monsters === 1 ? LAST_MONSTER_VALUE : 0)
      : BACKROW_VALUE;
  const costs = m.selects.map(cost);
  return {
    type: R.SELECT_CARD,
    indicies: [costs.indexOf(Math.min(...costs))],
  };
}

/** The CPU's move under Sacrifices Must Be Made: `decision` itself, or a move that keeps a card on its field. */
export function keepSacrifice(duel, m, decision) {
  // From Main Phase 1 the Battle Phase may end the turn too: when the opponent goes first, its first Battle Phase is
  // skipped (the coin toss in passives.script) and the turn goes straight to the End Phase (relic stress sim 2026-12-26).
  const idleEnding =
    m?.type === M.SELECT_IDLECMD &&
    (decision?.action === I.TO_EP || decision?.action === I.TO_BP);
  const ending =
    idleEnding ||
    (m?.type === M.SELECT_BATTLECMD && decision?.action === B.TO_EP);
  if (!ending || !relicOn(duel)) return decision;
  if (m.type === M.SELECT_IDLECMD && loneStrongMonster(duel, m.player)) {
    // Going to the Battle Phase first is fine: Main Phase 2 asks again.
    return (decision.action === I.TO_EP && setSpare(duel, m)) || decision;
  }
  if (fieldCount(duel, m.player) > 0) return decision;
  if (idleEnding) {
    const place = IDLE_PLACES.find(([list]) => m[list]?.length);
    return place
      ? { type: R.SELECT_IDLECMD, action: place[1], index: 0 }
      : decision;
  }
  // From the Battle Phase, Main Phase 2 still lets it Set or Summon something.
  if (m.type === M.SELECT_BATTLECMD && decision?.action === B.TO_EP && m.to_m2)
    return { type: R.SELECT_BATTLECMD, action: B.TO_M2, index: null };
  return decision;
}
