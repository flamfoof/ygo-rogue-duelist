// Coins a three-player game pays in rooms with the shop ("Shop setting" in docs/online-ideas/draft-onslaught.md on the
// online-ideas branch). The clients count each player's actions and send them with the result; the Worker turns the
// counts all three agree on into coins, so both sides import this file.

// Coins for 1st, 2nd and 3rd place. A shared place pays the lowest position it covers, as with points.
export const PLACE_COINS = [160, 280, 400];
export const ACTION_COINS_LIMIT = 40;

// [count needed, coins], each paid once per game: the milestones of Tag Duels that need no win (duel_rewards.py).
const COUNT_STEPS = [
  [1, 2],
  [3, 4],
  [5, 6],
  [8, 9],
  [12, 12],
];
const LIFE_STEPS = [
  [500, 2],
  [1500, 4],
  [3000, 6],
  [5000, 10],
  [8000, 15],
];
const MILESTONES = {
  summons: COUNT_STEPS,
  specialSummons: COUNT_STEPS,
  sets: COUNT_STEPS,
  spells: COUNT_STEPS,
  traps: COUNT_STEPS,
  effects: COUNT_STEPS,
  attacks: COUNT_STEPS,
  damage: LIFE_STEPS,
  healed: LIFE_STEPS,
};
export const ACTIONS = Object.keys(MILESTONES);

const isCount = (count) => Number.isSafeInteger(count) && count >= 0;

// The players' action counts as they come over the wire, with the keys in a fixed order so that copies compare equal;
// null if they are not complete.
export function cleanActions(actions) {
  if (!Array.isArray(actions) || actions.length !== PLACE_COINS.length)
    return null;
  if (
    !actions.every((counts) => ACTIONS.every((key) => isCount(counts?.[key])))
  )
    return null;
  return actions.map((counts) =>
    Object.fromEntries(ACTIONS.map((key) => [key, counts[key]])),
  );
}

export function actionCoins(counts) {
  let coins = 0;
  for (const [action, steps] of Object.entries(MILESTONES))
    for (const [needed, reward] of steps)
      if (counts[action] >= needed) coins += reward;
  return Math.min(ACTION_COINS_LIMIT, coins);
}

// What a finished game pays each seat: [{ place, actions }] in coins. A forfeited game pays nothing, and whoever
// surrendered gets no more than 1st place does, so that giving up early is never the best deal.
export function gameCoins({
  places,
  actions,
  forfeit = null,
  surrendered = [],
}) {
  const coins = [];
  let position = 0;
  for (const group of places) {
    position += group.length;
    for (const seat of group)
      coins[seat] = {
        place: surrendered.includes(seat)
          ? PLACE_COINS[0]
          : PLACE_COINS[position - 1],
        actions: actions ? actionCoins(actions[seat]) : 0,
      };
  }
  if (forfeit !== null) coins[forfeit] = { place: 0, actions: 0 };
  return coins;
}
