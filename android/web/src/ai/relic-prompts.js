// The CPU's answers to the questions relics ask (which card to return, banish or add, which Type to declare, which die
// result to choose), for whichever seat owns the relic. duel.js labels such a prompt with its relic (m.relic); relic-play.js
// asks here first and keeps the policy's own answer when this file has none (null). Reads only public cards and the
// deciding seat's own hand and Deck.
import { L, M, R } from "../engine/engine.js";

const TYPE_MONSTER = 0x1,
  TYPE_FLIP = 0x200000,
  POS_FACEUP = 0x5,
  FAIRY = 4n;
// Their cards rank above ours in a "remove 1 card" pick; what the card is worth decides inside each group.
const FOE_FIRST = 100000;
// A card of ours that costs less than this to send back is returned by Mulligan's Offer (handLoss scale: about one
// average monster).
const MULLIGAN_KEEP = 1200;
// Omni Banishment thins the Deck only while it keeps more cards than this: later every card is a turn against decking out.
const OMNI_DECK_FLOOR = 20;
// DIVINE and Divine-Beast (Genetic Override): no card in the game supports or needs them, so theirs lose all support.
const DIVINE = 0x40n,
  DIVINE_BEAST = 0x200000n;
const RETURNS_WHEN_BANISHED = /If this card is banished[^.]*Special Summon/i;

const onField = (c) => c.location === L.MZONE || c.location === L.SZONE;
const text = (duel, c) => duel.cards?.get?.(c.code)?.desc || "";
const atk = (duel, c) => Math.max(0, duel.data?.[c.code]?.attack ?? 0);

// What a card on the field is worth to its controller, in the policy's eyes.
const fieldValue = (smart, c) =>
  c.location === L.MZONE ? smart.targetValue(c) : smart.backValue(c);

// "Remove 1 card on the field": their most valuable one; one of ours only when it must be, the cheapest.
const removeFromField = ({ smart, p }, c) =>
  !onField(c)
    ? null
    : c.controller === p
      ? -fieldValue(smart, c)
      : FOE_FIRST + fieldValue(smart, c);

// Banishing from a GY: their strongest monster; ours stay there.
const removeFromGrave = ({ duel, p }, c) =>
  c.controller === p ? -FOE_FIRST - atk(duel, c) : 1 + atk(duel, c);

// The best card of the whole Deck: what Gold Sarcophagus would take.
const deckSearch = ({ smart, m }, c) =>
  smart.targetScore("Gold Sarcophagus", c, {
    text: "",
    min: m.min,
    cands: m.selects,
  });

// Omni Banishment: a monster that comes back when banished, else the card we would miss least. A boss is a poor hand card
// (low handLoss) but still a card we want, so its ATK counts too.
function omniPick(ask, c) {
  if (RETURNS_WHEN_BANISHED.test(text(ask.duel, c))) return FOE_FIRST;
  return -Math.max(ask.smart.handLoss(c), atk(ask.duel, c));
}

// Returning Tide takes our own Swords of Revealing Light back every turn: played again, their monsters never attack.
const tidePick = (ask, c) =>
  c.controller === ask.p &&
  c.position & POS_FACEUP &&
  ask.duel.name(c.code) === "Swords of Revealing Light" &&
  ask.duel.query(1 - ask.p, L.MZONE).some(Boolean)
    ? 2 * FOE_FIRST
    : removeFromField(ask, c);

// Jar of Echoes turns one of our monsters face-down each Standby Phase: a Flip monster (its effect again), else the one
// that is the best wall.
function echoPick({ duel }, c) {
  const row = duel.data?.[c.code] || {};
  return row.type & TYPE_FLIP
    ? FOE_FIRST
    : (row.defense || 0) - (row.attack || 0);
}

const CARD_PICKS = {
  jar_of_echoes: echoPick,
  returning_tide: tidePick,
  spell_ambush: removeFromField,
  eye_of_the_typhoon: removeFromField,
  tailwind: removeFromField,
  cyclone_crown: removeFromField,
  typhoon: removeFromField,
  ghost_destruction: removeFromGrave,
  destiny_draw: deckSearch,
  omni_banishment: omniPick,
  infernal_recruiter: ({ smart, m }, c) =>
    smart.targetScore("Sangan", c, { text: "", min: m.min, cands: m.selects }),
};

const cancelled = { type: R.SELECT_CARD, indicies: null };

function pickCard(ask) {
  const { m, relic, smart } = ask;
  if (relic === "cursed_mulligans_offer") return mulligan(ask);
  const score = CARD_PICKS[relic];
  if (!score || (m.min > 1 && m.max > 1)) return null;
  const ranked = m.selects
    .map((c, index) => ({ c, index, value: score(ask, c) }))
    .sort((a, b) => b.value - a.value);
  if (ranked.some((x) => x.value === null || x.value === undefined))
    return null;
  // Ghost Destruction may banish nothing: our own GY stays as it is.
  const best = ranked[0];
  if (
    relic === "ghost_destruction" &&
    best.value < 0 &&
    (m.can_cancel || m.min === 0)
  )
    return cancelled;
  return smart && { type: R.SELECT_CARD, indicies: [best.index] };
}

// Mulligan's Offer: only the cards we would discard first go back, not the whole hand.
function mulligan({ m, smart }) {
  const back = m.selects
    .map((c, index) => ({ index, loss: smart.handLoss(c) }))
    .filter((x) => x.loss < MULLIGAN_KEEP)
    .sort((a, b) => a.loss - b.loss)
    .slice(0, m.max)
    .map((x) => x.index);
  if (back.length >= Math.max(1, m.min))
    return { type: R.SELECT_CARD, indicies: back };
  return m.can_cancel || m.min === 0 ? cancelled : null;
}

// The Type or Attribute most of our own monsters have (Deck, hand, field and GY).
function commonBit(duel, p, field, available) {
  const count = new Map();
  for (const place of [L.DECK, L.HAND, L.MZONE, L.GRAVE])
    for (const c of duel.query(p, place)) {
      const row = c && duel.data?.[c.code];
      if (!row || !(row.type & TYPE_MONSTER)) continue;
      const bit = BigInt(row[field] || 0);
      if (bit && (bit & available) === bit)
        count.set(bit, (count.get(bit) || 0) + 1);
    }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Unstable DNA gives everyone the declared Type and Attribute: ours, so our own support still works. Genetic Override
// changes only their monsters: one nothing supports.
function declare({ duel, m, p, relic }) {
  const isRace = m.type === M.ANNOUNCE_RACE,
    available = BigInt(m.available ?? 0),
    unsupported = isRace ? DIVINE_BEAST : DIVINE;
  let bit = null;
  if (relic === "genetic_override" && available & unsupported)
    bit = unsupported;
  else if (relic === "unstable_dna")
    bit = commonBit(duel, p, isRace ? "race" : "attribute", available);
  if (bit === null) return null;
  return isRace
    ? { type: R.ANNOUNCE_RACE, races: [bit] }
    : { type: R.ANNOUNCE_ATTRIB, attributes: [Number(bit)] };
}

// Second Coin Toss: the die result each card does the most with. Every other card wants the highest number.
const HIGHEST_DIE = 6;
const DIE_RESULTS = {
  "Dark Master - Zorc": 1, // destroys all their monsters
  "Dangerous Machine Type-6": 3, // draws 1 card
  "Snipe Hunter": 2, // 1 and 6 miss
  Dicephoon: 2, // destroys 1 Spell/Trap
  "Terrorking Archfiend": 2, // negates on 2 or 5
  "Infernalqueen Archfiend": 2,
  "Vilepawn Archfiend": 3,
  "Darkbishop Archfiend": 3,
  "Desrook Archfiend": 3,
  "Shadowknight Archfiend": 3,
  "Skull Archfiend of Lightning": 3,
  "Roulette Spider": 5, // negates the attack and burns
  "Level Conversion Lab": 2, // no Tribute needed
};
const DANGEROUS_MACHINE_DESTROY = 5,
  DICEPHOON_TWO = 5;

// Agido Summons a Fairy from our GY whose Level is the result (6 = Level 6 or higher): the strongest one's Level.
function agidoLevel(duel, p) {
  const best = duel
    .query(p, L.GRAVE)
    .filter((c) => c && BigInt(duel.data?.[c.code]?.race || 0) === FAIRY)
    .sort((a, b) => atk(duel, b) - atk(duel, a))[0];
  return Math.min(HIGHEST_DIE, (best && duel.data[best.code].level) || 1);
}

function dieResult({ duel, m, p, smart }) {
  const code = duel.resolvingChain || duel.effect?.code,
    name = duel.name(code),
    options = (m.options || []).map(Number);
  const theirs = duel.query(1 - p, L.MZONE).filter(Boolean);
  let wanted = DIE_RESULTS[name] ?? HIGHEST_DIE;
  if (smart.destroysByDieLevel(code)) {
    const worth = options.map((level) => smart.dieLevelValue(level));
    wanted = options[worth.indexOf(Math.max(...worth))];
  } else if (name === "Dangerous Machine Type-6" && theirs.length)
    wanted = DANGEROUS_MACHINE_DESTROY;
  else if (name === "Needle Wall" && theirs.length)
    // Its numbers count their Main Monster Zones from our right, which is their first zone.
    wanted =
      1 +
      theirs.reduce((a, b) =>
        smart.targetValue(b) > smart.targetValue(a) ? b : a,
      ).sequence;
  else if (
    name === "Dicephoon" &&
    duel.query(1 - p, L.SZONE).filter(Boolean).length > 1
  )
    wanted = DICEPHOON_TWO;
  else if (name === "Agido") wanted = agidoLevel(duel, p);
  const index = options.indexOf(wanted);
  return index < 0 ? null : { type: R.ANNOUNCE_NUMBER, value: index };
}

/** The answer to relic prompt `m`, or null to keep the policy's own. `smart` is the deciding seat's policy. */
export function answerRelicPrompt(duel, m, smart) {
  const ask = { duel, m, smart, p: m.player, relic: m.relic };
  if (m.type === M.SELECT_CARD && m.selects?.length) return pickCard(ask);
  if (m.type === M.ANNOUNCE_RACE || m.type === M.ANNOUNCE_ATTRIB)
    return declare(ask);
  if (m.type === M.ANNOUNCE_NUMBER && m.relic === "second_coin_toss")
    return dieResult(ask);
  if (
    m.type === M.SELECT_YESNO &&
    m.relic === "omni_banishment" &&
    duel.query(m.player, L.DECK).length <= OMNI_DECK_FLOOR
  )
    return { type: R.SELECT_YESNO, yes: false };
  return null;
}
