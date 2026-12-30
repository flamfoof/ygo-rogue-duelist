// Answers for a player who has left a Draft Onslaught duel that is still under way: the engine may go on asking them
// until the turn can end. Decline whatever can be declined, otherwise take the first choice. Every client works these
// out for itself from the same prompt, so nothing is sent. `attempt` counts the engine's refusals of this prompt and
// moves on to another choice.
import {
  OcgAttribute,
  OcgLocation,
  OcgMessageType as M,
  OcgRace,
  OcgResponseType as R,
  SelectBattleCMDAction,
  SelectIdleCMDAction,
  cardMatchesOpcode,
} from "../../vendor/package/dist/index.js";
import { DuelEngine } from "../engine/engine.js";

// MSG_SELECT_PLACE's mask: the asker's zones in the low half, the opponent's in the high half.
const HALF_BITS = 16;
const ZONE_ROWS = [
  { location: OcgLocation.MZONE, offset: 0, count: 7 },
  { location: OcgLocation.SZONE, offset: 8, count: 8 },
];
// Card positions as the engine numbers them.
const POSITIONS = [1, 2, 4, 8];
const ROCK_PAPER_SCISSORS_CHOICES = 3;

const turn = (list, attempt) => list[attempt % list.length];

// `count` different positions of a list of `length`, starting further along with each attempt.
const indices = (length, count, attempt) =>
  Array.from(
    { length: Math.min(count, length) },
    (_, i) => (attempt + i) % length,
  );

// The fewest cards allowed, then one more each time every starting point has been refused.
function cardPick(prompt, type, attempt) {
  const extra = Math.floor(attempt / Math.max(prompt.selects.length, 1));
  const count = Math.min(prompt.min + extra, prompt.max);
  return { type, indicies: indices(prompt.selects.length, count, attempt) };
}

function freeZones(prompt) {
  const free = [];
  for (let half = 0; half < 2; half++)
    for (const { location, offset, count } of ZONE_ROWS)
      for (let sequence = 0; sequence < count; sequence++) {
        const bit = 1 << (half * HALF_BITS + offset + sequence);
        const player = half ? 1 - prompt.player : prompt.player;
        if (!(prompt.field_mask & bit))
          free.push({ player, location, sequence });
      }
  return free;
}

function places(prompt, type, attempt) {
  const free = freeZones(prompt);
  return {
    type,
    places: indices(free.length, prompt.count || 1, attempt).map(
      (i) => free[i],
    ),
  };
}

function idle(prompt) {
  const answer = (action) => ({
    type: R.SELECT_IDLECMD,
    action,
    index: null,
  });
  if (prompt.to_ep) return answer(SelectIdleCMDAction.TO_EP);
  return answer(SelectIdleCMDAction.TO_BP);
}

function battle(prompt, attempt) {
  const answer = (action, index = null) => ({
    type: R.SELECT_BATTLECMD,
    action,
    index,
  });
  if (prompt.to_ep) return answer(SelectBattleCMDAction.TO_EP);
  if (prompt.to_m2) return answer(SelectBattleCMDAction.TO_M2);
  return answer(
    SelectBattleCMDAction.SELECT_BATTLE,
    attempt % prompt.attacks.length,
  );
}

function unselect(prompt, attempt) {
  const all = prompt.select_cards.length + prompt.unselect_cards.length;
  const index =
    prompt.can_finish && !attempt
      ? null
      : attempt % (prompt.select_cards.length || all);
  return { type: R.SELECT_UNSELECT_CARD, index };
}

function counters(prompt) {
  let left = prompt.count;
  return {
    type: R.SELECT_COUNTER,
    counters: prompt.cards.map((card) => {
      const placed = Math.min(left, card.count);
      left -= placed;
      return placed;
    }),
  };
}

const openBits = (mask, values) => values.filter((v) => (mask & v) !== 0);

// `count` of the races or attributes on offer. The engine lists races as BigInts and attributes as numbers.
function declared(prompt, attempt, values, type, key) {
  const offered = BigInt(prompt.available);
  const open = values.filter((v) => (BigInt(v) & offered) !== 0n);
  const chosen = indices(open.length, prompt.count, attempt);
  return { type, [key]: chosen.map((i) => open[i]) };
}

export function leaverAnswer(prompt, attempt, cardData) {
  switch (prompt.type) {
    case M.SELECT_IDLECMD:
      return idle(prompt);
    case M.SELECT_BATTLECMD:
      return battle(prompt, attempt);
    case M.SELECT_EFFECTYN:
      return { type: R.SELECT_EFFECTYN, yes: false };
    case M.SELECT_YESNO:
      return { type: R.SELECT_YESNO, yes: false };
    case M.SELECT_CHAIN:
      return {
        type: R.SELECT_CHAIN,
        index: prompt.forced ? attempt % prompt.selects.length : null,
      };
    case M.SELECT_OPTION:
      return {
        type: R.SELECT_OPTION,
        index: attempt % prompt.options.length,
      };
    case M.SELECT_CARD:
      return cardPick(prompt, R.SELECT_CARD, attempt);
    case M.SELECT_TRIBUTE:
      return cardPick(prompt, R.SELECT_TRIBUTE, attempt);
    case M.SELECT_UNSELECT_CARD:
      return unselect(prompt, attempt);
    case M.SELECT_PLACE:
      return places(prompt, R.SELECT_PLACE, attempt);
    case M.SELECT_DISFIELD:
      return places(prompt, R.SELECT_DISFIELD, attempt);
    case M.SELECT_POSITION:
      return {
        type: R.SELECT_POSITION,
        position: turn(openBits(prompt.positions, POSITIONS), attempt),
      };
    case M.SELECT_COUNTER:
      return counters(prompt);
    case M.SELECT_SUM:
      return {
        type: R.SELECT_SUM,
        indicies: DuelEngine.prototype.sumSelection.call(
          DuelEngine.prototype,
          prompt,
        ),
      };
    case M.SORT_CARD:
    case M.SORT_CHAIN:
      return { type: R.SORT_CARD, order: null };
    case M.ANNOUNCE_RACE:
      return declared(
        prompt,
        attempt,
        Object.values(OcgRace),
        R.ANNOUNCE_RACE,
        "races",
      );
    case M.ANNOUNCE_ATTRIB:
      return declared(
        prompt,
        attempt,
        Object.values(OcgAttribute),
        R.ANNOUNCE_ATTRIB,
        "attributes",
      );
    case M.ANNOUNCE_CARD: {
      const fits = Object.values(cardData).filter((card) =>
        cardMatchesOpcode(card, prompt.opcodes),
      );
      return { type: R.ANNOUNCE_CARD, card: turn(fits, attempt).code };
    }
    case M.ANNOUNCE_NUMBER:
      // The answer is the number's place in the list.
      return {
        type: R.ANNOUNCE_NUMBER,
        value: attempt % prompt.options.length,
      };
    case M.ROCK_PAPER_SCISSORS:
      return {
        type: R.ROCK_PAPER_SCISSORS,
        value: 1 + (attempt % ROCK_PAPER_SCISSORS_CHOICES),
      };
    default:
      throw new Error(`No answer for message ${prompt.type}`);
  }
}
