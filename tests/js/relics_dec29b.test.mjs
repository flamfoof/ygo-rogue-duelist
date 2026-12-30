// Fixes from the player reports of 2026-12-29 (evening), played in the real core: Ring of Defense counts LP that a card
// sets instead of dealing damage, the log names the card that really deals an effect's damage, and Union Buster works with
// every Union monster and keeps Union Hangar's effect.
import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MobileDuel,
  M,
  R,
  I,
  B,
  L,
} from "../../android/web/src/engine/duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
const START_LP = 8000;
const OPENING_HAND = 5;
const JIRAI_GUMO = id("Jirai Gumo");
const KURIBOH = id("Kuriboh");
const PLATFORM = id("Heavy Mech Support Platform");
const MACHINE = id("Mechanicalchaser");
const MACHINE_ATK = 1850;
const PROTON_BLAST = id("Proton Blast");
const MAX_SEEDS = 30; // duels tried until the coin lands on heads

let duel, ring, unionBuster;
beforeAll(async () => {
  [ring, unionBuster] = JSON.parse(
    execFileSync(
      path.join(ROOT, "python/python.exe"),
      [
        "-B",
        "-c",
        "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
          "print(json.dumps([passives.script({'curses':[],'challenge_level':0,'character':0,'artifacts':[key]},telemetry=False) for key in ('ring_of_defense','union_buster')]))",
      ],
      { cwd: ROOT, encoding: "utf8" },
    ),
  );
  duel = await new MobileDuel([...meta.cards, ...(meta.tokenCards || [])]).init(
    [
      json("android/web/public/engine-data.json"),
      json("android/web/public/scripts.json"),
    ],
  );
});

// Player 0's Jirai Gumo attacks on turn 3.
function attackWithJiraiGumo(lua, setup = "", seed = 1) {
  const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() Duel.MoveToField(Duel.CreateToken(0,${JIRAI_GUMO}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) ${setup} end) Duel.RegisterEffect(s,0)`;
  const deck = Array(40).fill(KURIBOH);
  duel.start(
    deck,
    deck,
    START_LP,
    START_LP,
    5,
    seed,
    [],
    [],
    `${hook}\n${lua}`,
  );
  for (
    let i = 0;
    i < 500 && duel.pending && !duel.finished && duel.turn <= 3;
    i++
  ) {
    const m = duel.pending;
    if (m.type === M.SELECT_IDLECMD)
      duel.respond({
        type: R.SELECT_IDLECMD,
        action: m.player === 0 && m.to_bp ? I.TO_BP : I.TO_EP,
        index: null,
      });
    else if (m.type === M.SELECT_BATTLECMD)
      duel.respond(
        m.attacks.length && m.player === 0
          ? { type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 }
          : { type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null },
      );
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
}

describe("Player reports of Dec 29 (evening) in the core", () => {
  it("Ring of Defense counts the LP Jirai Gumo halves", () => {
    attackWithJiraiGumo(`Duel.CallCoin=function() return false end\n${ring}`);
    expect(duel.lp[0]).toBe(START_LP / 2);
    expect(duel.events.filter((x) => x.kind === "self_lp_loss")).toEqual([
      { kind: "self_lp_loss", amount: START_LP / 2 },
    ]);
  });

  it("the log credits Proton Blast's damage to Proton Blast, not to the coin card", () => {
    const blast = `Duel.MoveToField(Duel.CreateToken(0,${PROTON_BLAST}),0,0,LOCATION_SZONE,POS_FACEUP,true)`;
    duel.logs = [];
    const credited = () =>
      duel.logs.filter((line) => line.startsWith("Opponent loses 500 LP"));
    for (let seed = 1; seed <= MAX_SEEDS && !credited().length; seed++)
      attackWithJiraiGumo("-- SHADOW_RUN_RNG 2", blast, seed);
    expect(credited()).toEqual(["Opponent loses 500 LP · Proton Blast"]);
  });

  it("Union Buster equips Heavy Mech Support Platform to any Machine and adds a Union in the Standby Phase", () => {
    const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() Duel.SendtoHand(Duel.CreateToken(0,${MACHINE}),0,REASON_RULE) end) Duel.RegisterEffect(s,0)`;
    duel.start(
      Array(40).fill(PLATFORM),
      Array(40).fill(KURIBOH),
      START_LP,
      START_LP,
      OPENING_HAND,
      1,
      [],
      [],
      `${hook}\n${unionBuster}`,
    );
    const toMainPhase = () => {
      while (duel.pending.type !== M.SELECT_IDLECMD) duel.respond(duel.auto());
    };
    toMainPhase();
    // The opening hand, Union Hangar's Union and the card drawn for the turn.
    const unions = duel.query(0, L.HAND).filter((c) => c?.code === PLATFORM);
    expect(unions).toHaveLength(OPENING_HAND + 2);
    duel.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_SUMMON,
      index: duel.pending.summons.findIndex((c) => c.code === MACHINE),
    });
    toMainPhase();
    const machine = duel.query(0, L.MZONE).find((c) => c?.code === MACHINE);
    // +400 from Union Buster and +500 from Heavy Mech Support Platform.
    expect(machine.attack).toBe(MACHINE_ATK + 400 + 500);
  });
});
