// Shared by the Draft Onslaught engine tests and tools/onslaught_engine/simulate.mjs: loads the patched engine and
// plays it with seeded random choices.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import createCore, {
  OcgAttribute,
  OcgLocation as L,
  OcgMessageType as M,
  OcgRace,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
  SelectIdleCMDAction as I,
  cardMatchesOpcode,
} from "../../android/web/vendor/package/dist/index.js";
import { DuelEngine } from "../../android/web/src/engine/engine.js";
import { OnslaughtDuel } from "../../android/web/src/onslaught/onslaught-duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
// Written by tools/onslaught_engine/build.sh.
export const ENGINE_WASM = path.join(
  ROOT,
  "android/web/vendor/onslaught/ocgcore.sync.wasm",
);
export const engineBuilt = () => fs.existsSync(ENGINE_WASM);

const read = (file) =>
  fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, "");

// Card data, scripts and Decks are read once per process and shared; no duel changes them.
let data = null;
const gameData = () =>
  (data ??= {
    cardData: JSON.parse(read("android/web/public/engine-data.json")),
    scripts: JSON.parse(read("android/web/public/scripts.json")),
    deckPool: gameDecks(),
  });

// A new engine, with its own duel state, over the shared game data.
export async function loadEngine(wasm = ENGINE_WASM) {
  const core = await createCore({
    sync: true,
    wasmBinary: fs.readFileSync(wasm),
  });
  return { core, ...gameData() };
}

export function randomSource(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

export function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// The game's opponent Decks (assets/data/decks) as { name, main, extra }.
function gameDecks() {
  const folder = "assets/data/decks";
  return fs
    .readdirSync(path.join(ROOT, folder))
    .filter((name) => name.endsWith(".ydk"))
    .sort()
    .map((name) => {
      const deck = { name, main: [], extra: [] };
      let part = null;
      for (const line of read(`${folder}/${name}`).split(/\r?\n/)) {
        if (line === "#main") part = deck.main;
        else if (line === "#extra") part = deck.extra;
        else if (line.startsWith("!")) part = null;
        else if (/^\d+$/.test(line)) part?.push(Number(line));
      }
      return deck;
    });
}

const pick = (list, random) => Math.floor(random() * list.length);
const bits = (mask, values) => values.filter((v) => (mask & v) !== 0);

function idleAnswer(prompt, random) {
  const lists = [
    [I.SELECT_SUMMON, prompt.summons, 6],
    [I.SELECT_SPECIAL_SUMMON, prompt.special_summons, 6],
    [I.SELECT_POS_CHANGE, prompt.pos_changes, 1],
    [I.SELECT_MONSTER_SET, prompt.monster_sets, 2],
    [I.SELECT_SPELL_SET, prompt.spell_sets, 4],
    [I.SELECT_ACTIVATE, prompt.activates, 6],
  ];
  const options = [];
  for (const [action, list, weight] of lists)
    list.forEach((_, index) => options.push({ action, index, weight }));
  if (prompt.to_bp) options.push({ action: I.TO_BP, index: null, weight: 5 });
  if (prompt.to_ep) options.push({ action: I.TO_EP, index: null, weight: 2 });
  let roll = random() * options.reduce((sum, o) => sum + o.weight, 0);
  const choice = options.find((o) => (roll -= o.weight) < 0) ?? options.at(-1);
  return {
    type: R.SELECT_IDLECMD,
    action: choice.action,
    index: choice.index,
  };
}

function battleAnswer(prompt, random) {
  const answer = (action, index = null) => ({
    type: R.SELECT_BATTLECMD,
    action,
    index,
  });
  if (prompt.attacks.length && random() < 0.85)
    return answer(B.SELECT_BATTLE, pick(prompt.attacks, random));
  if (prompt.chains.length && random() < 0.4)
    return answer(B.SELECT_CHAIN, pick(prompt.chains, random));
  if (prompt.to_ep) return answer(B.TO_EP);
  if (prompt.to_m2) return answer(B.TO_M2);
  return answer(B.SELECT_BATTLE, pick(prompt.attacks, random));
}

function placeAnswer(prompt, type, random) {
  const free = [];
  for (let half = 0; half < 2; half++)
    for (const [location, offset, count] of [
      [L.MZONE, 0, 7],
      [L.SZONE, 8, 8],
    ])
      for (let sequence = 0; sequence < count; sequence++) {
        const bit = 1 << (half * 16 + offset + sequence);
        if (!(prompt.field_mask & bit))
          free.push({
            player: half ? 1 - prompt.player : prompt.player,
            location,
            sequence,
          });
      }
  return { type, places: shuffled(free, random).slice(0, prompt.count || 1) };
}

// Between `min` and `max` different positions of `list`.
function indices(list, min, max, random) {
  const most = Math.min(max, list.length);
  const count = min + Math.floor(random() * (most - min + 1));
  return shuffled([...list.keys()], random).slice(0, Math.max(count, 0));
}

function counterAnswer(prompt) {
  let left = prompt.count;
  const counters = prompt.cards.map((card) => {
    const placed = Math.min(left, card.count);
    left -= placed;
    return placed;
  });
  return { type: R.SELECT_COUNTER, counters };
}

// A legal-looking answer to `prompt`; the engine asks again (RETRY) when it is not.
export function randomAnswer(prompt, random, cardData) {
  switch (prompt.type) {
    case M.SELECT_IDLECMD:
      return idleAnswer(prompt, random);
    case M.SELECT_BATTLECMD:
      return battleAnswer(prompt, random);
    case M.SELECT_EFFECTYN:
      return { type: R.SELECT_EFFECTYN, yes: random() < 0.7 };
    case M.SELECT_YESNO:
      return { type: R.SELECT_YESNO, yes: random() < 0.6 };
    case M.SELECT_OPTION:
      return { type: R.SELECT_OPTION, index: pick(prompt.options, random) };
    case M.SELECT_CARD:
      return {
        type: R.SELECT_CARD,
        indicies: indices(prompt.selects, prompt.min, prompt.max, random),
      };
    case M.SELECT_TRIBUTE:
      return {
        type: R.SELECT_TRIBUTE,
        indicies: indices(prompt.selects, prompt.min, prompt.max, random),
      };
    case M.SELECT_UNSELECT_CARD: {
      if (prompt.can_finish && random() < 0.4)
        return { type: R.SELECT_UNSELECT_CARD, index: null };
      const all = prompt.select_cards.length + prompt.unselect_cards.length;
      const list = prompt.select_cards.length || all;
      return {
        type: R.SELECT_UNSELECT_CARD,
        index: Math.floor(random() * list),
      };
    }
    case M.SELECT_CHAIN: {
      const activate =
        prompt.selects.length && (prompt.forced || random() < 0.5);
      return {
        type: R.SELECT_CHAIN,
        index: activate ? pick(prompt.selects, random) : null,
      };
    }
    case M.SELECT_PLACE:
      return placeAnswer(prompt, R.SELECT_PLACE, random);
    case M.SELECT_DISFIELD:
      return placeAnswer(prompt, R.SELECT_DISFIELD, random);
    case M.SELECT_POSITION: {
      const open = bits(prompt.positions, [1, 2, 4, 8]);
      return { type: R.SELECT_POSITION, position: open[pick(open, random)] };
    }
    case M.SELECT_COUNTER:
      return counterAnswer(prompt);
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
    case M.ANNOUNCE_RACE: {
      const open = Object.values(OcgRace).filter(
        (v) => (v & BigInt(prompt.available)) !== 0n,
      );
      return {
        type: R.ANNOUNCE_RACE,
        races: shuffled(open, random).slice(0, prompt.count),
      };
    }
    case M.ANNOUNCE_ATTRIB: {
      const open = bits(Number(prompt.available), Object.values(OcgAttribute));
      return {
        type: R.ANNOUNCE_ATTRIB,
        attributes: shuffled(open, random).slice(0, prompt.count),
      };
    }
    case M.ANNOUNCE_CARD: {
      const fits = Object.values(cardData).filter((card) =>
        cardMatchesOpcode(card, prompt.opcodes),
      );
      return { type: R.ANNOUNCE_CARD, card: fits[pick(fits, random)].code };
    }
    case M.ANNOUNCE_NUMBER:
      return {
        type: R.ANNOUNCE_NUMBER,
        value: pick(prompt.options, random),
      };
    case M.ROCK_PAPER_SCISSORS:
      return {
        type: R.ROCK_PAPER_SCISSORS,
        value: 1 + pick([1, 2, 3], random),
      };
    default:
      throw new Error(`No answer for message ${prompt.type}`);
  }
}

// How often an answer is preceded by a turn order reversal, as if a reversal card had resolved.
const REVERSAL_CHANCE = 0.03;

export function maybeReverse(duel, random) {
  if (duel.canReverse() && random() < REVERSAL_CHANCE) duel.reverse();
}

// A duel between three (or `players`) of the game's Decks, chosen and shuffled from `seed`, and the random source that
// plays it.
export function randomGame(
  engine,
  seed,
  order,
  { players = 3, ...options } = {},
) {
  const random = randomSource(seed * 7919);
  const chosen = shuffled(engine.deckPool, random).slice(0, players);
  const duel = new OnslaughtDuel({
    ...engine,
    seed,
    order,
    ...options,
    decks: chosen.map((deck) => ({
      main: shuffled(deck.main, random),
      extra: deck.extra,
    })),
  });
  return { duel, random, names: chosen.map((deck) => deck.name) };
}
