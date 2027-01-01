// The CPU under Sacrifices Must Be Made (src/ai/upkeep-guard.js, smart_policy.js upkeepLoss), in the real core: it gives up
// its least useful card, and Sets a spare Spell for it before its turn ends (user, 2026-12-31).
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MobileDuel, L } from "../../android/web/src/engine/duel.js";
import { SACRIFICE_RELIC } from "../../android/web/src/ai/upkeep-guard.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (p) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
const script = execFileSync(
  path.join(ROOT, "python/python.exe"),
  [
    "-B",
    "-c",
    "import sys;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
      `print(passives.script({'curses':[],'challenge_level':0,'character':0,'artifacts':['${SACRIFICE_RELIC}']},telemetry=False))`,
  ],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
);
const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
]);
const START_LP = 8000;
const DECK = 40;
const DEAD_DRAW = "Blue-Eyes White Dragon"; // no Tributes: never played, so only the tested cards matter
const CPU = 1;
const FODDER = "Kuriboh"; // the other side always has one to give up

// Plays the CPU's first turn with `field` and `hand` added at its Draw Phase; returns its cards by name and place.
function cpuTurn({ field = [], hand = [] }) {
  const token = (name) => `Duel.CreateToken(${CPU},${id(name)})`;
  const place = ([name, zone, position]) =>
    `Duel.MoveToField(${token(name)},${CPU},${CPU},${zone},${position},true)`;
  const setup = [
    ...field.map(place),
    ...hand.map((name) => `Duel.SendtoHand(${token(name)},nil,REASON_RULE)`),
  ].join(" ");
  const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetCondition(function() return Duel.GetTurnPlayer()==${CPU} end) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`;
  const fill = (name) => Array.from({ length: DECK }, () => id(name));
  duel.start(
    fill(FODDER),
    fill(DEAD_DRAW),
    START_LP,
    START_LP,
    1,
    1,
    [],
    [],
    `${hook}\n${script}`,
  );
  duel.aiModifiers = {
    ...(duel.aiModifiers || {}),
    activeRelics: [[SACRIFICE_RELIC], []],
  };
  for (
    let i = 0;
    i < 1000 && duel.pending && !duel.finished && duel.turn <= 2;
    i++
  )
    duel.respond(duel.auto());
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
  const names = (location) =>
    duel
      .query(CPU, location)
      .filter((c) => c?.code)
      .map((c) => duel.name(c.code));
  return {
    monsters: names(L.MZONE),
    back: names(L.SZONE),
    hand: names(L.HAND),
    grave: names(L.GRAVE),
  };
}
const ATTACKER = (name) => [name, "LOCATION_MZONE", "POS_FACEUP_ATTACK"];
const SET = (name) => [name, "LOCATION_SZONE", "POS_FACEDOWN"];

describe("the CPU under Sacrifices Must Be Made", () => {
  it("Sets a spare Spell and sends it instead of its monsters", () => {
    const end = cpuTurn({
      field: [ATTACKER("Summoned Skull"), ATTACKER("Gemini Elf")],
      hand: ["Black Luster Ritual"],
    });
    expect(end.monsters.sort()).toEqual(["Gemini Elf", "Summoned Skull"]);
    expect(end.grave).toContain("Black Luster Ritual");
  });
  it("sends the spare Spell, not the good Trap beside it", () => {
    const end = cpuTurn({
      field: [ATTACKER("Summoned Skull"), SET("Mirror Force")],
      hand: ["Black Luster Ritual"],
    });
    expect(end.back).toContain("Mirror Force");
    expect(end.grave).toContain("Black Luster Ritual");
  });
  it("gives up the weakest monster when there is nothing spare", () => {
    const end = cpuTurn({
      field: [ATTACKER("Summoned Skull"), ATTACKER("Skull Servant")],
    });
    expect(end.monsters).toEqual(["Summoned Skull"]);
  });
  it("keeps a strong Spell in hand when something cheaper is on the field", () => {
    const end = cpuTurn({
      field: [ATTACKER("Summoned Skull"), SET("Black Luster Ritual")],
      hand: ["Monster Reborn"],
    });
    expect(end.hand).toContain("Monster Reborn");
    expect(end.grave).toContain("Black Luster Ritual");
  });
  it("Sets the spare Spell, not the strong one, on an empty field", () => {
    const end = cpuTurn({ hand: ["Heavy Storm", "Black Luster Ritual"] });
    expect(end.grave).toContain("Black Luster Ritual");
    expect(end.grave).not.toContain("Heavy Storm");
  });
});
