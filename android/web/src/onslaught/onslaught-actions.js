// Counts what each player does in a three-player duel, for the coins of rooms with the shop (onslaught-coins.js). Fed
// with the engine's messages, which are the same on all three clients, so their counts agree.
import { L, M } from "../engine/duel.js";
import { ACTIONS } from "./onslaught-coins.js";

const TYPE_MONSTER = 1;
const TYPE_SPELL = 2;

export const createActions = (seats) =>
  seats.map(() => Object.fromEntries(ACTIONS.map((action) => [action, 0])));

// `sides[side]` is the game seat on that engine side; `typeOf(code)` a card's type bits.
export function countAction(actions, message, sides, typeOf) {
  const { type, player } = message;
  const add = (side, action, amount = 1) => {
    const counts = actions[sides[side]];
    if (counts) counts[action] += amount;
  };
  const side = message.controller ?? player;
  if ([M.SUMMONING, M.FLIPSUMMONING, M.SPSUMMONING].includes(type)) {
    add(side, "summons");
    if (type === M.SPSUMMONING) add(side, "specialSummons");
  } else if (type === M.SET) add(side, "sets");
  else if (type === M.CHAINING) {
    const kind = typeOf(message.code);
    if (kind & TYPE_MONSTER) add(side, "effects");
    else add(side, kind & TYPE_SPELL ? "spells" : "traps");
  } else if (type === M.ATTACK && message.card?.location === L.MZONE)
    add(message.card.controller, "attacks");
  else if (type === M.DAMAGE) add(1 - player, "damage", message.amount);
  else if (type === M.RECOVER) add(player, "healed", message.amount);
}
