// Plays Mod Maker effect blocks in the duel engine: a test card with the blocks (built by the game's own Python) is put
// on a set-up board, turn 3 starts, and the case's card is activated or its event caused. Used by mod_blocks*.test.mjs.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MobileDuel } from "../../../android/web/src/engine/duel.js";
import { M, L, R, I } from "../../../android/web/src/engine/engine.js";
import { testDuelSetup } from "../../../android/web/src/mods/mod-test-duel.js";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
export const TEST_CARD = 900200001;
export const LEVER = 900200002; // a Normal Spell that runs a case's `event` Lua as it resolves
const START_LP = 8000;
const MAX_ANSWERS = 400;
const TYPES = {
  m_main: 0x21,
  s_normal: 0x2,
  s_cont: 0x20002,
  s_quick: 0x10002,
  s_field: 0x80002,
  s_equip: 0x40002,
  t_normal: 0x4,
  t_cont: 0x20004,
};
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const lua = (name) =>
  fs.readFileSync(path.join(ROOT, "assets/data/randomizer", name), "utf8");

// Runs a line of the game's Python with a JSON argument on its input and reads the JSON it prints.
export function python(code, input) {
  const setup =
    "import sys,json; sys.path.insert(0,'game'); import game_path; game_path.install(); data=json.load(sys.stdin); ";
  const run = spawnSync(
    path.join(ROOT, "python/python.exe"),
    ["-X", "utf8", "-B", "-c", setup + code],
    {
      cwd: ROOT,
      encoding: "utf8",
      input: JSON.stringify(input),
      maxBuffer: 1 << 28,
    },
  );
  if (run.status !== 0) throw Error(run.stderr);
  return JSON.parse(run.stdout.trim().split("\n").pop());
}

const EMPTY = {
  kind: "activated",
  conds: [],
  costs: [],
  acts: [],
  limits: [],
  others: [],
};
// The script and text of each case's card, all from one Python run.
export function buildCards(cases) {
  const cards = cases.map((one) => ({
    name: "Test Card",
    slot: one.slot || "s_normal",
    frame: "",
    effects: (one.effects || [one.effect]).map((effect) => ({
      ...EMPTY,
      ...effect,
    })),
  }));
  return python(
    "import randomizer as r, mod_hooks as h; data=[{**c,'effects':[h.band_acts(e) for e in c['effects']]} for c in data]; print(json.dumps([dict(script=r._deal_script(c),text=r._deal_text(c)) for c in data]))",
    cards,
  );
}

// The Lua and text of each case's relic (a case with `relic`: its block effects), all from one Python run.
export function buildRelics(cases) {
  return python(
    "import mod_relic_blocks as m; print(json.dumps([dict(script=m.lua(e),text=m.text(e)) for e in data]))",
    cases.map((one) => one.relic),
  );
}

let shared;
function resources() {
  shared ||= {
    content: json("android/web/public/content.json"),
    engine: json("android/web/public/engine-data.json"),
    scripts: {
      ...json("android/web/public/scripts.json"),
      "randomizer.lua": lua("randomizer.lua"),
      "mod-blocks.lua": lua("mod-blocks.lua"),
    },
  };
  return shared;
}

// Lua that runs once as turn 3's Main Phase starts (tp is 0, the player with the test card).
const onTurn3 = (code) => `do local done=false local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START+PHASE_MAIN1)
e:SetCondition(function() return not done and Duel.GetTurnCount()>=3 end)
e:SetOperation(function(e) done=true local tp=0 ${code} end) Duel.RegisterEffect(e,0) end\n`;

const LOCATIONS = {
  hand: L.HAND,
  monsters: L.MZONE,
  spells: L.SZONE,
  gy: L.GRAVE,
  banished: L.REMOVED,
  deck: L.DECK,
  extra: L.EXTRA,
};
export function board(e) {
  const side = (player) =>
    Object.fromEntries(
      Object.entries(LOCATIONS).map(([name, location]) => [
        name,
        (e.query(player, location) || []).filter(Boolean),
      ]),
    );
  return {
    you: { ...side(0), lp: e.lp[0] },
    opp: { ...side(1), lp: e.lp[1] },
    turn: e.turn,
  };
}

function gameCard(id, slot, text) {
  const monster = slot.startsWith("m_");
  return {
    id,
    name: id === LEVER ? "Test Lever" : "Test Card",
    desc: text,
    type: monster
      ? "Effect Monster"
      : slot[0] === "s"
        ? "Spell Card"
        : "Trap Card",
    data: {
      code: id,
      alias: 0,
      setcodes: [],
      type: TYPES[slot],
      level: monster ? 4 : 0,
      attribute: monster ? 16 : 0,
      race: monster ? "1" : "0",
      attack: monster ? 1000 : 0,
      defense: monster ? 1000 : 0,
      lscale: 0,
      rscale: 0,
      link_marker: 0,
    },
    strings: Array(16).fill(""),
  };
}

const leverScript = (code) => `local s,id=GetID()
function s.initial_effect(c)
 local e=Effect.CreateEffect(c) e:SetType(EFFECT_TYPE_ACTIVATE) e:SetCode(EVENT_FREE_CHAIN)
 e:SetOperation(function(e,tp,eg,ep,ev,re,r,rp) ${code} end) c:RegisterEffect(e)
end`;

// Plays the cases of a list whose place in it is `part` of `parts` and returns the ones that went wrong, with why.
export async function failures(cases, build, part, parts) {
  const mine = cases.filter((_, i) => i % parts === part);
  const built = build(mine);
  const wrong = [];
  for (const [i, one] of mine.entries()) {
    const result = await playCase(one, built[i]);
    if (result.errors.length || !one.expect(result))
      wrong.push(
        `${one.name}: ${result.errors[0] || "wrong board"} (${built[i].text})`,
      );
    result.e.destroy();
  }
  return wrong;
}

// Plays one case until your Main Phase asks for the next move (or one.until holds) and returns what happened:
// before, after (boards), errors, offered (could the card be activated), e (the duel; the caller destroys it).
export async function playCase(one, built) {
  const { content, engine, scripts } = resources();
  const mine = [
    gameCard(TEST_CARD, one.slot || "s_normal", built.text),
    gameCard(LEVER, "s_normal", ""),
  ];
  const cards = [...content.cards, ...content.tokenCards, ...mine];
  const you = one.event
    ? { ...one.you, hand: [...(one.you?.hand || []), LEVER] }
    : one.you || {};
  const set = testDuelSetup({ you, opponent: one.opponent || {} }, cards, 7);
  const data = {
    ...engine,
    ...Object.fromEntries(mine.map((card) => [card.id, card.data])),
  };
  const e = await new MobileDuel(cards).init([
    data,
    {
      ...scripts,
      [`c${TEST_CARD}.lua`]: one.relic ? "" : built.script,
      [`c${LEVER}.lua`]: leverScript(one.event || ""),
    },
  ]);
  const relic = one.relic ? built.script : "";
  const rule = [one.lua ? onTurn3(one.lua) : "", relic, set.lua].join("\n");
  let state = e.start(
    set.you.deck.main,
    set.opponent.deck.main,
    one.you?.lp || START_LP,
    one.opponent?.lp || START_LP,
    0,
    7,
    set.you.deck.extra,
    set.opponent.deck.extra,
    rule,
    0,
  );
  e.replayRecord = null;
  const result = { e, before: null, offered: null, prompts: [], hints: [] };
  let moves = [
    ...(one.moves ||
      (one.event ? [LEVER] : one.passive || one.relic ? [] : ["activate"])),
  ];
  let waiting = one.trigger;
  for (let i = 0; i < MAX_ANSWERS && !state.finished && e.pending; i++) {
    const prompt = e.pending;
    const idle =
      prompt.type === M.SELECT_IDLECMD && prompt.player === 0 && e.turn >= 3;
    if (idle) result.before ||= board(e);
    let move = null;
    while (idle && moves.length && !move)
      move = moveAnswer(e, prompt, moves.shift(), result);
    if (idle && !move && !(one.until && !one.until(e))) break;
    if (one.until && !moves.length && e.turn >= 3 && one.until(e)) break;
    if (e.turn >= 3) result.prompts.push(prompt);
    const triggered = waiting && !move ? trigger(e, prompt) : null;
    if (triggered) waiting = false;
    state = e.respond(
      move ||
        one.answer?.(e, prompt) ||
        triggered ||
        pickOne(prompt) ||
        e.auto(),
    );
  }
  result.after = board(e);
  result.finished = state.finished;
  result.errors = e.errors.map(String).filter((line) => !/^\d+$/.test(line));
  return result;
}

// A pick that may be left empty ("you can add up to 1 card") takes its first card, so that the block does something.
function pickOne(prompt) {
  if (prompt.type !== M.SELECT_CARD || prompt.min > 0 || !prompt.selects.length)
    return null;
  return { type: R.SELECT_CARD, indicies: [0] };
}

// A case with `trigger`: the test card on your field uses its effect the first time an event lets it.
function trigger(e, prompt) {
  if (prompt.type !== M.SELECT_CHAIN || prompt.player !== 0 || e.turn < 3)
    return null;
  const index = prompt.selects.findIndex(
    (card) => card.code === TEST_CARD && card.location === L.MZONE,
  );
  return index < 0 ? null : { type: R.SELECT_CHAIN, index };
}

// The answer for one move: "activate" (the test card), a card id to activate, or a function (e, prompt) => response.
// Null when the move cannot be made.
function moveAnswer(e, prompt, move, result) {
  if (typeof move === "function") return move(e, prompt);
  const code = move === "activate" ? TEST_CARD : move;
  const index = prompt.activates.findIndex((card) => card.code === code);
  if (move === "activate") result.offered = index >= 0;
  if (index < 0) return null;
  return { type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index };
}

export { L, M, R, I };
