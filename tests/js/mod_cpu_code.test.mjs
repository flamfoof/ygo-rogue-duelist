// A mod's own CPU (code/cpu.js; user, 2027-01-01): what it is told, which answers count, and the game's CPU as the fallback.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { L, M, MobileDuel } from "../../android/web/src/engine/duel.js";
import {
  cpuAnswer,
  hasCpuCode,
  setCpuCodeReport,
  startCpuCode,
} from "../../android/web/src/mods/mod-cpu-code.js";
import { checkedAnswer } from "../../android/web/src/ai/cpu-question.js";

const json = (name) =>
  JSON.parse(
    readFileSync(`android/web/public/${name}`, "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("content.json");
const deckOf = (name) => {
  const text = readFileSync(`assets/data/decks/${name}.ydk`, "utf8");
  const ids = (part) => (part.match(/^\d+$/gm) || []).map(Number);
  const [main, extra = ""] = text.split("!side")[0].split("#extra");
  return { main: ids(main), extra: ids(extra) };
};
const MINE = deckOf("a-peculiar-trio-tier-2");
const THEIRS = deckOf("aileen-rao-tier-2");
const SEED = 7;
const MAX_TURNS = 14;
const MAX_ANSWERS = 1500;
const DUEL = { mode: "campaign", cpu: { id: 3, name: "Aria" }, boss: true };
const mod = { id: "test", name: "Test Mod" };

let engine;
let problems = [];
beforeAll(async () => {
  engine = await new MobileDuel([
    ...meta.cards,
    ...(meta.tokenCards || []),
  ]).init([json("engine-data.json"), json("scripts.json")]);
  setCpuCodeReport((text) => problems.push(text));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

// The mod's only CPU is replaced by each test, and gives every decision back to the game afterwards.
let cpu = {};
const use = async (definition) => {
  problems = [];
  cpu = definition;
  globalThis.testCpu = {
    plays: (duel) => cpu.plays?.(duel) ?? true,
    choose: (...args) => cpu.choose?.(...args),
  };
  const code = `export default (cpu) => cpu.add({ id: "t", ...globalThis.testCpu })`;
  return startCpuCode([
    { mod, url: `data:text/javascript,${encodeURIComponent(code)}` },
  ]);
};
afterEach(() => {
  cpu = {};
});

/** Plays a duel; seat 1 answers with `answer`. Returns every answer given, as text. */
function play(answer, watch = () => {}) {
  let state = engine.start(
    MINE.main,
    THEIRS.main,
    8000,
    8000,
    5,
    SEED,
    MINE.extra,
    THEIRS.extra,
  );
  const answers = [];
  while (
    !state.finished &&
    state.turn <= MAX_TURNS &&
    answers.length < MAX_ANSWERS
  ) {
    watch(engine.pending);
    const response = engine.pending.player === 1 ? answer() : engine.auto();
    answers.push(JSON.stringify(response));
    state = engine.respond(response);
  }
  return answers;
}
const withMods = () => cpuAnswer(engine, DUEL);

it("without a mod, and with one that returns nothing, the duel is the game's own", async () => {
  expect(hasCpuCode()).toBe(false);
  const own = play(() => engine.auto());
  expect(play(withMods)).toEqual(own);
  let asked = 0;
  await use({ choose: () => void asked++ });
  expect(play(withMods)).toEqual(own);
  expect(asked).toBeGreaterThan(20);
  await use({ choose: (question) => question.gameMove ?? undefined });
  expect(play(withMods)).toEqual(own);
  expect(problems).toEqual([]);
});

it("tells the board without the cards the CPU cannot see", async () => {
  const hiddenSeen = [];
  let hands = 0;
  await use({
    choose(question) {
      for (const c of question.opponent.hand) {
        hands++;
        if (c.id) hiddenSeen.push(c);
      }
      for (const c of [
        ...question.opponent.monsters,
        ...question.opponent.spells,
        ...(question.cards || []).filter((x) => x.side === "opponent"),
      ])
        if (!c.faceUp && c.zone !== "graveyard" && c.id) hiddenSeen.push(c);
      for (const c of question.me.hand) expect(c.name).not.toBe("");
    },
  });
  play(withMods, () => {
    // Nothing of a question may stay behind on the engine.
    expect(engine.decisionViewer ?? null).toBe(null);
    expect(engine.decisionQueries ?? null).toBe(null);
  });
  expect(hands).toBeGreaterThan(50);
  // Only cards an effect showed the CPU may carry a name.
  for (const c of hiddenSeen)
    expect(
      engine.fieldKnowledge.known(1, { ...c, controller: 0 }) ||
        c.zone === "hand",
    ).toBe(true);
  expect(hiddenSeen.length).toBeLessThan(hands / 10);
});

it("plays the moves the code picks", async () => {
  const kinds = new Set();
  await use({
    plays: (duel) => duel.cpu.name === "Aria" && duel.boss,
    choose(question, memory, duel) {
      kinds.add(question.kind);
      expect(duel).toEqual(DUEL);
      memory.count = (memory.count || 0) + 1;
      if (question.kind === "main")
        return question.moves.find((move) => move.does === "end_turn")?.index;
    },
  });
  const seen = [];
  play(withMods, (prompt) => {
    if (prompt.player === 1 && prompt.type === M.SELECT_IDLECMD)
      seen.push(
        engine.query(1, L.MZONE).filter(Boolean).length +
          engine.query(1, L.SZONE).filter(Boolean).length,
      );
  });
  expect(seen.length).toBeGreaterThan(3);
  expect(Math.max(...seen)).toBe(0); // it never played a card
  expect(kinds.has("main")).toBe(true);
  expect(problems).toEqual([]);
});

it("switches failing code off for the duel, says why once, and the game's CPU goes on", async () => {
  const own = play(() => engine.auto());
  for (const [choose, reason] of [
    [() => 999, /999 is not a move/],
    [
      () => {
        throw Error("my mistake");
      },
      /my mistake/,
    ],
    [async () => 0, /cannot be async/],
  ]) {
    let asked = 0;
    await use({
      choose: (...args) => {
        asked++;
        return choose(...args);
      },
    });
    expect(play(withMods)).toEqual(own);
    expect(asked).toBe(1);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(reason);
    expect(problems[0]).toMatch(/^Test Mod: its CPU "t" was switched off/);
    play(withMods);
    expect(asked).toBe(2); // the next duel tries it again
  }
});

it("stops asking in a turn that never ends", async () => {
  let asked = 0;
  await use({
    choose: (question) => {
      asked++;
      return question.gameMove ?? undefined;
    },
  });
  engine.start(MINE.main, THEIRS.main, 8000, 8000, 5, SEED);
  while (engine.pending.type !== M.SELECT_IDLECMD)
    engine.respond(engine.auto());
  for (let i = 0; i < 300; i++) withMods(); // the same prompt again and again
  expect(asked).toBe(200);
});

it("checks a choice of several cards", () => {
  const prompt = {
    type: M.SELECT_CARD,
    min: 1,
    max: 2,
    selects: [{}, {}, {}],
  };
  expect(checkedAnswer(prompt, [], [2, 0]).indicies).toEqual([2, 0]);
  for (const wrong of [[], [0, 0], [3], [0, 1, 2], 0, ["0"]])
    expect(() => checkedAnswer(prompt, [], wrong)).toThrow();
  const tribute = {
    type: M.SELECT_TRIBUTE,
    min: 2,
    max: 2,
    selects: [{ release_param: 2 }, { release_param: 1 }],
  };
  expect(checkedAnswer(tribute, [], [0]).indicies).toEqual([0]);
  expect(() => checkedAnswer(tribute, [], [1])).toThrow(/2 to 2 Tributes/);
});

it("the sample mod plays whole duels without a problem", async () => {
  await use({});
  const url = pathToFileURL(
    resolve("docs/modding/examples/cpu-sample/code/cpu.js"),
  ).href;
  expect(await startCpuCode([{ mod, url }])).toEqual([]);
  expect(play(withMods).length).toBeGreaterThan(50);
  expect(problems).toEqual([]);
});

it("names code that is not a CPU", async () => {
  const url = `data:text/javascript,${encodeURIComponent("export const x = 1")}`;
  expect((await startCpuCode([{ mod, url }]))[0]).toMatch(
    /must export a default function/,
  );
});
