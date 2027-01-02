// A mod's own CPU (JP on Discord; user, 2027-01-01): a trusted mod's code/cpu.js picks moves for the CPU in its duels.
//   export default function (cpu) {
//     cpu.add({ id: "my-cpu", plays: (duel) => duel.cpu.name === "Aria", choose: (question, memory, duel) => 0 });
//   }
// Callers ask cpuAnswer(engine, duel) where they asked engine.auto(): the campaign and Free Duels (mobile.js), Tag
// (tag-session.js), Watch CPU Duel (cpu-viewer.js, cpu-tournament.js) and the Mod Maker's deck test. Shadow Betting, the
// tutorial, Autobattle and Millennium Puzzlebox keep asking engine.auto(), so mods never play there. With no such mod,
// cpuAnswer is engine.auto().
//
// The game's own CPU always decides first: its answer is offered as question.gameMove, its bookkeeping stays right, and
// it is what happens when the code returns nothing or fails. Code that throws, answers something illegal or is slow is
// switched off for the rest of that duel. Code that never returns cannot be stopped.
import { checkedAnswer, cpuQuestion } from "../ai/cpu-question.js";

const ID = /^[a-z0-9][\w-]{0,39}$/i;
// An answer slower than SLOW_ANSWER_MS is noticeable on a phone; after MAX_SLOW_ANSWERS of them the code is switched off.
const SLOW_ANSWER_MS = 250;
const MAX_SLOW_ANSWERS = 3;
// Answers mods may give in one turn. After that the game's CPU finishes the turn: it knows when a move leads nowhere.
const MAX_ANSWERS_PER_TURN = 200;

// Every cpu.add() of every mod, in load order: {key, mod, plays, choose}.
const added = [];
// Duel engine -> what is kept for its current duel (see duelRecord).
const records = new WeakMap();
const reported = new Set();
let report = (text) => console.error(text);

/** Where problems of mods' CPU code are told (the Mods window and a message; the deck test's worker sends them on). */
export function setCpuCodeReport(listener) {
  report = listener;
}

export const hasCpuCode = () => added.length > 0;

function problem(cpu, error) {
  console.error("Mod CPU", cpu.key, error);
  const text = `${cpu.mod.name}: its CPU "${cpu.id}" was switched off for this duel (${error?.message || error}).`;
  if (reported.has(text)) return;
  reported.add(text);
  report(text);
}

// What code/cpu.js gets: nothing of the game but add().
function cpuApi(mod) {
  return Object.freeze({
    mod: Object.freeze({ ...mod }),
    add(definition) {
      const { id, plays, choose } = definition || {};
      if (!ID.test(String(id || "")))
        throw Error("cpu.add needs an id (letters, digits, - or _)");
      if (typeof choose !== "function")
        throw Error(`cpu "${id}" needs choose()`);
      if (plays !== undefined && typeof plays !== "function")
        throw Error(`cpu "${id}": plays must be a function`);
      const cpu = { id, key: `${mod.id}:${id}`, mod, plays, choose };
      const old = added.findIndex((entry) => entry.key === cpu.key);
      if (old >= 0) added[old] = cpu;
      else added.push(cpu);
    },
  });
}

/** Runs the trusted mods' code/cpu.js files ({mod: {id, name}, url}, in load order). Returns the problems. */
export async function startCpuCode(list) {
  const problems = [];
  for (const { mod, url } of list)
    try {
      const module = await import(/* @vite-ignore */ url);
      if (typeof module.default !== "function")
        throw Error("code/cpu.js must export a default function");
      await module.default(cpuApi(mod));
    } catch (error) {
      console.error(error);
      problems.push(`${mod.name}: its CPU code failed (${error.message}).`);
    }
  return problems;
}

// One engine plays many duels, one after the other: presentationDuel counts them.
function duelRecord(engine) {
  let record = records.get(engine);
  if (!record || record.duel !== engine.presentationDuel) {
    record = {
      duel: engine.presentationDuel,
      turn: 0,
      answers: 0,
      memories: new Map(), // "<cpu key>:<player>" -> that CPU's own notes for this duel
      off: new Set(), // keys of the CPUs switched off in this duel
      slow: new Map(), // key -> slow answers so far
    };
    records.set(engine, record);
  }
  if (record.turn !== engine.turn)
    Object.assign(record, { turn: engine.turn, answers: 0 });
  return record;
}

function memoryOf(record, cpu, player) {
  const key = `${cpu.key}:${player}`;
  if (!record.memories.has(key)) record.memories.set(key, {});
  return record.memories.get(key);
}

function noteTime(record, cpu, ms) {
  if (ms <= SLOW_ANSWER_MS) return;
  const count = (record.slow.get(cpu.key) || 0) + 1;
  record.slow.set(cpu.key, count);
  if (count < MAX_SLOW_ANSWERS) return;
  record.off.add(cpu.key);
  problem(cpu, `${count} answers took over ${SLOW_ANSWER_MS} ms`);
}

// One CPU's answer for the engine; undefined when it leaves the decision to the next one or the game.
function askCpu(cpu, record, prompt, duel, { question, moves }) {
  const started = performance.now();
  try {
    if (cpu.plays && !cpu.plays(structuredClone(duel))) return undefined;
    // Each CPU gets its own copy, so one mod's changes to it never reach another's.
    const answer = cpu.choose(
      structuredClone(question),
      memoryOf(record, cpu, prompt.player),
      structuredClone(duel),
    );
    if (answer === undefined || answer === null) return undefined;
    return checkedAnswer(prompt, moves, answer);
  } catch (error) {
    record.off.add(cpu.key);
    problem(cpu, error);
    return undefined;
  } finally {
    noteTime(record, cpu, performance.now() - started);
  }
}

/** Who plays in a Tag Duel: the CPU is the opposing team's duelist whose turn it is to act. */
export function tagDuelFacts(engine) {
  const acting = (team) => ({
    name: engine.tagNames?.[team]?.[engine.activeSeats?.[team] || 0] || "",
  });
  return { mode: "tag", cpu: acting(1), opponent: acting(0), boss: false };
}

/**
 * The CPU's answer to the engine's prompt: a mod's CPU when one wants this decision, else the game's.
 * `duel` says who plays: {mode, cpu: {id, name}, opponent: {id, name}, boss}. The last mod loaded is asked first.
 */
export function cpuAnswer(engine, duel = {}) {
  const prompt = engine.pending;
  const gameAnswer = engine.auto(prompt);
  if (!added.length) return gameAnswer;
  const record = duelRecord(engine);
  if (record.answers >= MAX_ANSWERS_PER_TURN) return gameAnswer;
  const asked = added.filter((cpu) => !record.off.has(cpu.key)).reverse();
  const offer = asked.length ? cpuQuestion(engine, prompt, gameAnswer) : null;
  if (!offer) return gameAnswer;
  for (const cpu of asked) {
    const answer = askCpu(cpu, record, prompt, duel, offer);
    if (answer === undefined) continue;
    record.answers++;
    return answer;
  }
  return gameAnswer;
}
