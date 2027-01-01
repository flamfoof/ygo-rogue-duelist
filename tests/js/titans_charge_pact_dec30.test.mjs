// Titan's Charge with Berserker's Pact (the user, 2026-12-30): a Level 7 or higher monster that destroys a monster by battle
// attacks 3 times, in the real duel engine with the Lua passives.py writes.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { MobileDuel, M, R, I, B } from "../../android/web/src/engine/duel.js";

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
const RUNS = {
  none: [],
  titan: ["titans_charge"],
  pact: ["cursed_berserkers_pact"],
  both: ["titans_charge", "cursed_berserkers_pact"],
  bothReversed: ["cursed_berserkers_pact", "titans_charge"],
};
const LP = 30000; // enough for the direct attacks to go on
const OWN_BATTLE_TURN = 3; // player 0 cannot attack on turn 1
const scripts = JSON.parse(
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        "base={'curses':[],'challenge_level':0,'character':0}\n" +
        `print(json.dumps({k:passives.script(dict(base,artifacts=a),telemetry=False) for k,a in ${JSON.stringify(RUNS)}.items()}))`,
    ],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  ),
);
const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
]);
const WALL = Array.from({ length: 40 }, () => id("Mountain"));
const BLUE_EYES = id("Blue-Eyes White Dragon"); // Level 8
const SKULL = id("Summoned Skull"); // Level 5
const KURIBOH = id("Kuriboh");

/** How often `attacker` attacks on its first Battle Phase against `targets` Attack Position Kuriboh. */
function attacksMade(run, attacker, targets) {
  const place = (code, player) =>
    `Duel.MoveToField(Duel.CreateToken(${player},${code}),${player},${player},LOCATION_MZONE,POS_FACEUP_ATTACK,true)`;
  const setup = [
    place(attacker, 0),
    ...Array(targets).fill(place(KURIBOH, 1)),
  ].join(" ");
  const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`;
  duel.start(WALL, WALL, LP, LP, 5, 5, [], [], `${hook}\n${scripts[run]}`);
  let attacks = 0;
  for (
    let i = 0;
    i < 1000 && duel.pending && duel.turn <= OWN_BATTLE_TURN;
    i++
  ) {
    const m = duel.pending;
    const mine = m.player === 0 && duel.turn === OWN_BATTLE_TURN;
    if (m.type === M.SELECT_IDLECMD)
      duel.respond({
        type: R.SELECT_IDLECMD,
        action: mine && m.to_bp ? I.TO_BP : I.TO_EP,
        index: null,
      });
    else if (m.type === M.SELECT_BATTLECMD) {
      const attack = mine && m.attacks.length > 0;
      if (attack) attacks++;
      duel.respond({
        type: R.SELECT_BATTLECMD,
        action: attack ? B.SELECT_BATTLE : B.TO_EP,
        index: attack ? 0 : null,
      });
    } else if (m.type === M.SELECT_CHAIN)
      duel.respond({ type: R.SELECT_CHAIN, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
  return attacks;
}

it.each([
  ["none", 1],
  ["titan", 2],
  ["pact", 2],
  ["both", 3],
  ["bothReversed", 3],
])("%s: Blue-Eyes White Dragon attacks %i time(s)", (run, times) => {
  expect(attacksMade(run, BLUE_EYES, 4)).toBe(times);
});

it("both: the third attack may be a direct one, and there is no fourth", () => {
  expect(attacksMade("both", BLUE_EYES, 1)).toBe(3);
});

it("both: a Level 5 monster only gets the Pact's attack", () => {
  expect(attacksMade("both", SKULL, 4)).toBe(2);
});
