// "Hex a rival" in a Draft Onslaught room: the steps of onslaught-hex.js on the room, the server's random curses and
// Junk cards. Only rooms with the setting on have room.onslaught.hex.
import { secureRandom } from "./draft-pool.mjs";
import {
  afterGame,
  chooseHex,
  createHex,
  drawCurses,
  startGame,
} from "../../android/web/src/onslaught/onslaught-hex.js";
import catalog from "./draft-catalog.json" with { type: "json" };

// The Junk curse's pack (Normal Monsters) and how many of its cards each cast adds.
const JUNK_PACK = "CUSTOM-STINKERS";
const JUNK_CARDS = 5;
// Room phases in which a hex can be cast: between two duels.
const HEX_PHASES = ["picking", "shopping", "drafting"];

function takeRandom(items, count) {
  const left = [...items];
  const taken = [];
  while (left.length && taken.length < count)
    taken.push(...left.splice(Math.floor(secureRandom() * left.length), 1));
  return taken;
}

function junkCards() {
  const { common, rare = [] } = catalog.packs.find(
    ({ id }) => id === JUNK_PACK,
  );
  return takeRandom(new Set([...common, ...rare]), JUNK_CARDS);
}

// Called as a duel starts, with room.decks set: the chosen hexes become this duel's.
export function startHexes(room) {
  const state = room.onslaught;
  if (!state.hex) return;
  state.hex = startGame(state.hex);
  for (const { target, curse } of state.hex.active) {
    if (curse !== "junk") continue;
    const deck = room.decks[target];
    const main = [...deck.main, ...junkCards()];
    deck.main = takeRandom(main, main.length);
  }
}

// Called once the duel is scored (room.onslaught.places and .match are up to date).
export function scoreHexes(room) {
  const state = room.onslaught;
  if (!state.hex) return;
  const result = {
    places: state.places,
    forfeit: state.forfeit,
    decided: state.match.winners.length > 0,
    midpoint: !!state.shadow,
  };
  state.hex = afterGame(state.hex, result, () => drawCurses(secureRandom));
}

// A new match: everyone may hex once again.
export function restartHexes(room) {
  if (room.onslaught.hex) room.onslaught.hex = createHex();
}

// The room operation "hex": body { target, curse }, or no curse to pass.
export function castHex(room, seat, body) {
  const state = room.onslaught;
  if (!state?.hex || !HEX_PHASES.includes(room.phase))
    throw Error("A hex can only be cast between duels.");
  state.hex = chooseHex(state.hex, seat, body, room.size);
}
