// Sacrifices Must Be Made (shadow relic, relics_dec26, 2026-12-26): as each End Phase ends the turn player sends 1 card they
// control to the GY, or loses. The CPU never ends its turn with an empty field while it can still put a card there,
// even a weak one (the user: "even if it means doing something like summoning an exodia piece or setting a normal
// spell"). It gives up the card it misses least, and before its turn ends it Sets a spare one from its hand when that costs
// less than anything on its field (user, 2026-12-31). duel.js auto() runs this after the CPU picked its move.
import { L, M, R, I, B } from "../engine/engine.js";

export const SACRIFICE_RELIC = "cursed_sacrifices_must_be_made";

// What puts a card on the field, cheapest first: a Set monster or Set Spell/Trap keeps the rest of the hand.
const IDLE_PLACES = [
  ["monster_sets", I.SELECT_MONSTER_SET],
  ["spell_sets", I.SELECT_SPELL_SET],
  ["summons", I.SELECT_SUMMON],
  ["special_summons", I.SELECT_SPECIAL_SUMMON],
];

const TRIBUTE_FREE_LEVEL = 4;
const PHASE_END = 0x200;
const FIELD_SPELL = 0x80002;
// What a Spell or Trap counts as when nothing rates the cards (`rate`): a small monster goes first.
const BACKROW_VALUE = 1200;
// Our only monster counts this much more: without it their monsters attack directly (flag 9e2c9444, Dec 28: it went to the
// GY although a Spell stood beside it).
const LAST_MONSTER_VALUE = 1500;
const plainRate = (card) => card.attack ?? BACKROW_VALUE;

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

// What losing each card of a field costs: `rate`, and more for the only monster.
function fieldCosts(cards, rate) {
  const monsters = cards.filter((c) => c.location === L.MZONE).length;
  return cards.map(
    (c) =>
      rate(c) +
      (c.location === L.MZONE && monsters === 1 ? LAST_MONSTER_VALUE : 0),
  );
}
const fieldCards = (duel, side) =>
  [L.MZONE, L.SZONE].flatMap((location) =>
    duel
      .query(side, location)
      .filter((c) => c && c.code)
      .map((c) => ({ ...c, location })),
  );
const cheapestOnField = (duel, side, rate) =>
  Math.min(...fieldCosts(fieldCards(duel, side), rate));
// Sets the card of the hand we miss least, when that is less than the cheapest card on the field (any card
// will do on an empty one); else null. Never one that
// needs a Tribute (that could be the monster it protects), nor a Field Spell over our own.
function setSpare(duel, m, rate) {
  const ownField = duel
    .query(m.player, L.SZONE)
    .some(
      (c) => c?.code && (duel.data[c.code]?.type & FIELD_SPELL) === FIELD_SPELL,
    );
  const options = [
    ...(m.spell_sets || []).map((card, index) => ({
      card,
      index,
      action: I.SELECT_SPELL_SET,
      allowed:
        !ownField || (duel.data[card.code]?.type & FIELD_SPELL) !== FIELD_SPELL,
    })),
    ...(m.monster_sets || []).map((card, index) => ({
      card: { attack: 0, ...card },
      index,
      action: I.SELECT_MONSTER_SET,
      allowed: (duel.data[card.code]?.level ?? 0) <= TRIBUTE_FREE_LEVEL,
    })),
  ]
    .filter(({ allowed }) => allowed)
    .map((option) => ({ ...option, cost: rate(option.card) }))
    .sort((a, b) => a.cost - b.cost);
  const [best] = options;
  return best && best.cost < cheapestOnField(duel, m.player, rate)
    ? { type: R.SELECT_IDLECMD, action: best.action, index: best.index }
    : null;
}
// Whether Main Phase 2 could still Set a card we miss less than anything on the field.
function spareInHand(duel, side, rate) {
  const cheapest = cheapestOnField(duel, side, rate);
  return duel
    .query(side, L.HAND)
    .some(
      (c) => c?.code && duel.data[c.code]?.level === 0 && rate(c) < cheapest,
    );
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

/** The card the CPU gives up to the relic: the one it misses least. `rate(card)`: what losing it costs (higher: keep). */
export function pickSacrifice(duel, m, decision, rate = plainRate) {
  if (!askedToSacrifice(duel, m)) return decision;
  const live = m.selects.map((c) => ({
    ...c,
    ...(duel.query(m.player, c.location)[c.sequence] || {}),
    location: c.location,
  }));
  const costs = fieldCosts(live, rate);
  return {
    type: R.SELECT_CARD,
    indicies: [costs.indexOf(Math.min(...costs))],
  };
}

/** The CPU's move under Sacrifices Must Be Made: `decision` itself, or a move that puts a spare card on its field. */
export function keepSacrifice(duel, m, decision, rate = plainRate) {
  // From Main Phase 1 the Battle Phase may end the turn too: when the opponent goes first, its first Battle Phase is
  // skipped (the coin toss in passives.script) and the turn goes straight to the End Phase (relic stress sim 2026-12-26).
  const idleEnding =
    m?.type === M.SELECT_IDLECMD &&
    (decision?.action === I.TO_EP || decision?.action === I.TO_BP);
  const ending =
    idleEnding ||
    (m?.type === M.SELECT_BATTLECMD && decision?.action === B.TO_EP);
  if (!ending || !relicOn(duel)) return decision;
  if (fieldCount(duel, m.player) > 0) {
    // Going to the Battle Phase first is fine: Main Phase 2 asks again.
    if (decision.action === I.TO_EP && m.type === M.SELECT_IDLECMD)
      return setSpare(duel, m, rate) || decision;
    return m.type === M.SELECT_BATTLECMD &&
      m.to_m2 &&
      spareInHand(duel, m.player, rate)
      ? { type: R.SELECT_BATTLECMD, action: B.TO_M2, index: null }
      : decision;
  }
  if (idleEnding) {
    const spare = setSpare(duel, m, rate);
    if (spare) return spare;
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
