// node tools/onslaught_engine/compare_builds.mjs OTHER_WASM [duels]
// Plays ordinary two-player duels on the published engine and on OTHER_WASM with the same seeds, Decks and choices,
// and reports how many gave the same message stream.
import fs from "node:fs";
import path from "node:path";
import createCore, {
  OcgDuelMode,
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition,
  OcgProcessResult,
} from "../../android/web/vendor/package/dist/index.js";
import {
  gameDecks,
  loadEngine,
  randomAnswer,
  randomSource,
  shuffled,
} from "../../tests/js/onslaught-engine.mjs";

const PUBLISHED = "android/web/vendor/package/lib/ocgcore.sync.wasm";
const other = process.argv[2];
const DUELS = Number(process.argv[3] || 400);
const MAX_ANSWERS = 20000;
const PLAYER = { startingLP: 8000, startingDrawCount: 5, drawCountPerTurn: 1 };
// The order within a run of these follows memory addresses, not the rules.
const HINTS = [M.CARD_HINT, M.PLAYER_HINT];

const { cardData, scripts } = await loadEngine(path.resolve(PUBLISHED));
const load = (wasm) =>
  createCore({ sync: true, wasmBinary: fs.readFileSync(wasm) });
const engines = [await load(PUBLISHED), await load(other)];
const text = (value) =>
  JSON.stringify(value, (key, v) => (typeof v === "bigint" ? String(v) : v));

function inSettledOrder(messages) {
  const out = [];
  for (let start = 0, end; start < messages.length; start = end) {
    end = start + 1;
    if (HINTS.includes(messages[start].type))
      while (end < messages.length && HINTS.includes(messages[end].type)) end++;
    out.push(...messages.slice(start, end).map(text).sort());
  }
  return out;
}

function play(core, seed, decks) {
  const random = randomSource(seed * 104729);
  const messages = [];
  const handle = core.createDuel({
    flags: OcgDuelMode.MODE_MR1,
    seed: [BigInt(seed), 17n, 71n, 31n],
    team1: PLAYER,
    team2: PLAYER,
    cardReader: (code) => cardData[code] || null,
    scriptReader: (name) => scripts[name.split("/").pop()] || null,
    errorHandler: () => {},
  });
  for (const name of ["constant.lua", "utility.lua"])
    core.loadScript(handle, name, scripts[name]);
  decks.forEach((deck, side) => {
    for (const [codes, location] of [
      [deck.main, L.DECK],
      [deck.extra, L.EXTRA],
    ])
      for (const code of codes)
        core.duelNewCard(handle, {
          code,
          team: side,
          duelist: 0,
          controller: side,
          location,
          sequence: 0,
          position: OcgPosition.FACEDOWN_DEFENSE,
        });
  });
  core.startDuel(handle);
  let prompt;
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const status = core.duelProcess(handle);
    const batch = core.duelGetMessage(handle);
    messages.push(...batch);
    if (batch.some((m) => m.type === M.WIN) || status === OcgProcessResult.END)
      break;
    if (status !== OcgProcessResult.WAITING) continue;
    if (!batch.some((m) => m.type === M.RETRY)) prompt = batch.at(-1);
    core.duelSetResponse(handle, randomAnswer(prompt, random, cardData));
  }
  core.destroyDuel(handle);
  return messages;
}

const decks = gameDecks();
const tally = { duels: DUELS, identical: 0, "same but for hint order": 0 };
const different = [];
for (let seed = 1; seed <= DUELS; seed++) {
  const random = randomSource(seed * 7919);
  const pair = shuffled(decks, random)
    .slice(0, 2)
    .map((deck) => ({
      main: shuffled(deck.main, random),
      extra: deck.extra,
    }));
  const [a, b] = engines.map((core) => play(core, seed, pair));
  if (text(a) === text(b)) tally.identical++;
  else if (text(inSettledOrder(a)) === text(inSettledOrder(b)))
    tally["same but for hint order"]++;
  else different.push(seed);
}
console.log(tally, "different:", different);
