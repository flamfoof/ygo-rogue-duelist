// Fixes from the Dec 30 review of flags: two randomized effects in the real duel engine (a skipped Draw Phase, the monster
// with the highest DEF), what a Draft spectator learns from a draw, and clicks in the Tag Duel windows.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import {
  MobileDuel,
  M,
  R,
  I,
  B,
  L,
} from "../../android/web/src/engine/duel.js";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const read = (p) =>
  fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, "");
const json = (p) => JSON.parse(read(p));
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
const ELF = id("Mystical Elf");
const ZOMBIE = id("Dragon Zombie"); // 0 DEF
const SMASHING_GROUND = id("Smashing Ground");
const DEALT = 191999311; // the randomized card's id
const NORMAL_SPELL = 0x2;
const DECK = 40;
const LP = 8000;
const START_HAND = 5;

const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  {
    ...json("android/web/public/scripts.json"),
    "randomizer.lua": read("assets/data/randomizer/randomizer.lua"),
  },
]);
const count = (player, loc) => duel.query(player, loc).filter(Boolean).length;

/** A Lua table from plain data, as the randomizer writes a card's blocks. */
function lua(value) {
  if (Array.isArray(value)) return `{${value.map(lua).join(",")}}`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .map(([k, v]) => `${k}=${lua(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

/** Teaches the engine one dealt Normal Spell with a single effect. */
function deal(acts) {
  const effect = { acts, conds: [], costs: [], limits: [], others: [] };
  duel.cards.set(DEALT, {
    id: DEALT,
    name: "Dealt",
    desc: "",
    type: "Spell Card",
  });
  duel.data = {
    ...duel.data,
    [DEALT]: {
      ...duel.data[ELF],
      code: DEALT,
      type: NORMAL_SPELL,
      level: 0,
      attack: 0,
    },
  };
  duel.scripts[`c${DEALT}.lua`] =
    `if not Randomizer then Duel.LoadScript("randomizer.lua") end
local s,id=GetID()
s.rand={slot="s_normal",frame="",effects={${lua(effect)}}}
function s.initial_effect(c) Randomizer.BuildReal(c,s,id) end`;
}

/** Plays through `turns`, activating the dealt Spell as soon as player 0 can. setup: Lua run as the duel starts. */
function play({ setup, turns }) {
  duel.start(
    Array(DECK).fill(ELF),
    Array(DECK).fill(ELF),
    LP,
    LP,
    START_HAND,
    START_HAND,
    [],
    [],
    `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`,
  );
  const handAtMain = {};
  for (let i = 0; i < 1000 && duel.pending && duel.turn <= turns; i++) {
    const m = duel.pending;
    if (m.type === M.SELECT_IDLECMD) {
      handAtMain[duel.turn] ??= count(m.player, L.HAND);
      const index = m.player
        ? -1
        : m.activates.findIndex((c) => c.code === DEALT);
      duel.respond(
        index >= 0
          ? { type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index }
          : { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null },
      );
    } else if (m.type === M.SELECT_BATTLECMD)
      duel.respond({ type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
  return handAtMain;
}
const giveDealt = `Duel.SendtoHand(Duel.CreateToken(0,${DEALT}),0,REASON_RULE)`;

it("a dealt Spell skips the opponent's next Draw Phase only", () => {
  deal([{ k: "skip_draw" }]);
  const hands = play({ setup: giveDealt, turns: 4 });
  expect(hands[2]).toBe(START_HAND);
  expect(hands[4]).toBe(START_HAND + 1);
});

it("a Draw Phase skipped from the opponent's own Standby Phase is their next turn's (flag eedd76c8)", () => {
  deal([{ k: "skip_draw" }]);
  // The effect resolves in turn 2's Standby Phase: their draw of turn 2 is past, so turn 4's is skipped.
  const skip = `if not Randomizer then Duel.LoadScript("randomizer.lua") end
local w=Effect.GlobalEffect() w:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) w:SetCode(EVENT_PHASE|PHASE_STANDBY)
w:SetCondition(function() return Duel.IsTurnPlayer(1) end)
w:SetOperation(function(e) e:Reset() Randomizer.RelicAct(e,0,nil,0,0,nil,0,0,{k="skip_draw"}) end) Duel.RegisterEffect(w,0)`;
  const hands = play({ setup: skip, turns: 6 });
  expect(hands[2]).toBe(START_HAND + 1);
  expect(hands[4]).toBe(hands[2]);
  expect(hands[6]).toBe(hands[4] + 1);
});

it("a randomized card with Smashing Ground's effect destroys a monster with 0 DEF (flag 18eaa711)", () => {
  const real = json("assets/data/randomizer-real-effects.json");
  deal(real[SMASHING_GROUND].e[0].acts);
  play({
    setup: `${giveDealt} Duel.MoveToField(Duel.CreateToken(1,${ZOMBIE}),1,1,LOCATION_MZONE,POS_FACEUP_ATTACK,true)`,
    turns: 1,
  });
  expect(count(1, L.MZONE)).toBe(0);
  expect(count(1, L.GRAVE)).toBe(1);
});

it("a Draft spectator's draw animation never knows the card; a Tag spectator's does", () => {
  const draw = { kind: "draw", player: 0, count: 1 };
  Object.defineProperty(draw, "codes", { value: [ELF] });
  const cues = (options, team = false) =>
    TagDuel.prototype.spectatorCues.call({ team }, [draw], options)[0];
  expect(cues()).toEqual({ kind: "draw", player: 0, count: 1 });
  expect(cues().codes).toBeUndefined();
  expect(cues({ hands: true }).codes).toEqual([ELF]);
  expect(cues({ hands: true }, true).codes).toBeUndefined();
});

it("a click in a Tag Duel window works after the mouse moved over the page (Quick Match save slots)", async () => {
  const listeners = {};
  const target = () => ({
    addEventListener: (type, run) => (listeners[type] ??= []).push(run),
    removeEventListener() {},
  });
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("location", { search: "" });
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("Audio", class {});
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  });
  vi.stubGlobal("document", { hidden: false, ...target() });
  const { TagUI } = await import("../../android/web/src/multiplayer/tag-ui.js");
  const root = { style: { setProperty() {} }, ...target(), contains: () => 0 };
  vi.spyOn(TagUI.prototype, "render").mockImplementation(() => {});
  const ui = new TagUI({
    root,
    content: {},
    profile: { unlocked: [0] },
    image: String,
    inspect() {},
    inspectPack() {},
    dialog() {},
  });
  const fire = (type, x) =>
    listeners[type].forEach((run) =>
      run({
        target: { closest: () => null },
        button: 0,
        clientX: x,
        clientY: 0,
      }),
    );
  fire("pointerdown", 0);
  fire("pointermove", 200);
  ui.dragged = true; // what moving over the page leaves behind
  fire("pointerdown", 200);
  expect(ui.dragged).toBe(false);
  vi.unstubAllGlobals();
});
