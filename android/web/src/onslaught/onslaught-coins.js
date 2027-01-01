// Coins a three-player game pays in rooms with the shop ("Shop setting" in docs/online-ideas/draft-onslaught.md on the
// online-ideas branch): a flat amount for each place and nothing for what happened in the game, so that a strong game
// does not also win the shop.

// Coins for 1st, 2nd and 3rd place. A shared place pays the lowest position it covers, as with points.
const PLACE_COINS = [150, 225, 300];

// What a finished game pays each seat: [{ place }] in coins. A forfeited game pays nothing.
export function gameCoins({ places, forfeit = null }) {
  const coins = [];
  let position = 0;
  for (const group of places) {
    position += group.length;
    for (const seat of group)
      coins[seat] = { place: PLACE_COINS[position - 1] };
  }
  if (forfeit !== null) coins[forfeit] = { place: 0 };
  return coins;
}
