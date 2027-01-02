// "Hex a rival" rules for the client and the Worker: who may curse whom, when, and for how long. The state is a plain
// object kept in room.onslaught.hex (only in rooms with the setting on); every function returns a new one. Seats are
// room seats. The curses' duel effects are in onslaught-curses.js.

// The solo boss curses this mode uses, with its own numbers (game/core/content.py CURSES). Relic Seal comes later.
export const HEX_CURSES = [
  {
    id: "frailty",
    name: "Cracked Blade",
    text: "Monsters you control lose 200 ATK.",
  },
  {
    id: "exposed",
    name: "Open Wound",
    text: "Battle damage you take is increased by 50%.",
  },
  {
    id: "tax",
    name: "Shadow Toll",
    text: "At the end of each of your turns: You take 100 damage.",
  },
  {
    id: "short_handed",
    name: "Thin Ranks",
    text: "Your opening hand contains 1 fewer card.",
  },
  {
    id: "hand_limiter",
    name: "Hand Limiter",
    text: "Your hand size limit is reduced by 2.",
  },
  {
    id: "spell_jammer",
    name: "Spell Jammer",
    text: "You must pay 300 LP to activate a Spell Card.",
  },
  {
    id: "trap_jammer",
    name: "Trap Jammer",
    text: "You must pay 300 LP to activate a Trap Card.",
  },
  {
    id: "junk",
    name: "Junk",
    text: "5 weak cards are shuffled into your Deck for this duel.",
  },
];
export const curseById = (id) => HEX_CURSES.find((curse) => curse.id === id);

// Curses to choose from.
const CURSE_OFFER = 3;
// With shadow relics, last place gets the midpoint reward after this game, so it brings no hex.
const REWARD_GAME = 2;

// `game`: duels scored in this match. `used`: seats that cast their hex. `offers`: seat -> curse ids to choose from.
// `chosen`: hexes for the next duel, `active`: those of the duel being played, each { by, target, curse }.
export const createHex = () => ({
  game: 0,
  used: [],
  offers: {},
  chosen: [],
  active: [],
});

export function drawCurses(random = Math.random) {
  const left = HEX_CURSES.map(({ id }) => id);
  return Array.from(
    { length: CURSE_OFFER },
    () => left.splice(Math.floor(random() * left.length), 1)[0],
  );
}

// A duel was scored: its hexes end, and whoever finished last may cast one (both losers of an instant win). Nobody
// does for forfeiting, after game 2 of a match with a midpoint reward (`midpoint`) or when the match is `decided`. `draw` gives one player's curses.
export function afterGame(
  hex,
  { places, forfeit = null, decided = false, midpoint = false },
  draw = drawCurses,
) {
  const game = hex.game + 1;
  const last =
    decided || (midpoint && game === REWARD_GAME) ? [] : places.at(-1);
  const offers = {};
  for (const seat of last)
    if (seat !== forfeit && !hex.used.includes(seat)) offers[seat] = draw();
  return { ...hex, game, offers, chosen: [], active: [] };
}

// `seat` casts `curse` on `target`, one of the other `players` seats, or passes with no curse. Throws what the player is
// told.
export function chooseHex(hex, seat, { target, curse }, players) {
  const offered = hex.offers[seat];
  if (!offered) throw Error("You have no hex to cast.");
  const offers = { ...hex.offers };
  delete offers[seat];
  if (curse == null) return { ...hex, offers };
  if (!offered.includes(curse)) throw Error("Choose one of your curses.");
  const isRival = Number.isInteger(target) && target >= 0 && target < players;
  if (!isRival || target === seat) throw Error("Choose a rival.");
  return {
    ...hex,
    offers,
    used: [...hex.used, seat],
    chosen: [...hex.chosen, { by: seat, target, curse }],
  };
}

// The next duel starts: the chosen hexes apply to it, and offers still open lapse.
export const startGame = (hex) => ({
  ...hex,
  offers: {},
  chosen: [],
  active: hex.chosen,
});
