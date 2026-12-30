// Fixes from the Dec 29 review of flags, in the real duel engine: randomized cards dealt the effect of Two-Man Cell Battle or
// Metamorphosis, and Rapid Morph beside the relic Fusion Gate.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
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
const read = (p) =>
  fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, "");
const json = (p) => JSON.parse(read(p));
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
const ELF = id("Mystical Elf"); // a Level 4 Normal Monster
const BUG = id("Man-Eater Bug"); // a Level 2 Effect Monster
const WITCH = id("Witch of the Black Forest"); // a Level 4 Effect Monster
const SWORDSMAN = id("Flame Swordsman"); // a Level 5 Fusion Monster
const LEVEL_5 = id("Curse of Dragon"); // same Level as Flame Swordsman, and none of its materials
const DEALT = 191999310; // the randomized card's id
const TYPE = { spell: 0x2, continuousSpell: 0x20002 };
const DECK = 40;
const LP = 8000;
const RELICS = { none: [], morphGate: ["rapid_morph", "fusion_gate"] };
const scripts = JSON.parse(
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        "base={'curses':[],'challenge_level':0,'character':0}\n" +
        `print(json.dumps({k:passives.script(dict(base,artifacts=a),telemetry=False) for k,a in ${JSON.stringify(RELICS)}.items()}))`,
    ],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  ),
);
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
const at = (player, loc) => duel.query(player, loc).map((c) => c?.code || 0);

/** Teaches the engine one dealt Spell with a single effect (its blocks as Lua). */
function deal(type, slot, effect) {
  duel.cards.set(DEALT, {
    id: DEALT,
    name: "Dealt",
    desc: "",
    type: "Spell Card",
  });
  duel.data = {
    ...duel.data,
    [DEALT]: { ...duel.data[ELF], code: DEALT, type, level: 0, attack: 0 },
  };
  duel.scripts[`c${DEALT}.lua`] =
    `if not Randomizer then Duel.LoadScript("randomizer.lua") end
local s,id=GetID()
s.rand={slot="${slot}",frame="",effects={${effect}}}
function s.initial_effect(c) Randomizer.BuildReal(c,s,id) end`;
}

/** Plays until `turns` is over. setup: Lua run as the duel starts; plan(m) answers the prompts of either player it wants to. */
function play({ relics = "none", extra = [], setup, turns, plan }) {
  const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`;
  const deck = Array(DECK).fill(BUG);
  duel.start(
    deck,
    deck,
    LP,
    LP,
    5,
    5,
    extra,
    [],
    `${hook}\n${scripts[relics]}`,
  );
  for (let i = 0; i < 1000 && duel.pending && duel.turn <= turns; i++) {
    const m = duel.pending;
    const own = plan?.(m);
    if (own) duel.respond(own);
    else if (m.type === M.SELECT_IDLECMD)
      duel.respond({ type: R.SELECT_IDLECMD, action: I.TO_EP, index: null });
    else if (m.type === M.SELECT_BATTLECMD)
      duel.respond({ type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
}

it("a dealt Two-Man Cell Battle asks the turn player, once, for a Level 4 Normal Monster (Gazza)", () => {
  deal(
    TYPE.continuousSpell,
    "s_cont",
    `{acts={{k="two_man_cell_battle"}},conds={},costs={},limits={},others={}}`,
  );
  const hand = (player, code) =>
    `Duel.SendtoHand(Duel.CreateToken(${player},${code}),${player},REASON_RULE)`;
  const asked = [];
  play({
    setup: [
      `Duel.MoveToField(Duel.CreateToken(0,${DEALT}),0,0,LOCATION_SZONE,POS_FACEUP,true)`,
      ...[0, 1].flatMap((p) => [hand(p, ELF), hand(p, ELF), hand(p, WITCH)]),
    ].join("\n"),
    turns: 2,
    plan: (m) => {
      if (m.type === M.SELECT_EFFECTYN && m.code === DEALT)
        asked.push([duel.turn, m.player]);
      return null;
    },
  });
  expect(asked).toEqual([
    [1, 0],
    [2, 1],
  ]);
  for (const player of [0, 1])
    expect(at(player, L.MZONE).filter(Boolean)).toEqual([ELF]);
});

it("a dealt Metamorphosis can be activated and Summons from a full field (flag 6c7eb47f)", () => {
  deal(
    TYPE.spell,
    "s_normal",
    `{acts={{k="ss_fusion_same_level"}},conds={},costs={{k="tribute_level_for_fusion"}},limits={},others={}}`,
  );
  let used = false;
  play({
    extra: [SWORDSMAN],
    setup: `for i=1,5 do Duel.MoveToField(Duel.CreateToken(0,${LEVEL_5}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) end
 Duel.SendtoHand(Duel.CreateToken(0,${DEALT}),0,REASON_RULE)`,
    turns: 1,
    plan: (m) => {
      const index = m.activates?.findIndex((c) => c.code === DEALT) ?? -1;
      if (m.type !== M.SELECT_IDLECMD || index < 0 || used) return null;
      used = true;
      return { type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index };
    },
  });
  expect(used).toBe(true);
  expect(at(0, L.MZONE)).toContain(SWORDSMAN);
});

it("Rapid Morph takes any monster while you own Fusion Gate (RegalSeraph)", () => {
  let summoned = false;
  play({
    relics: "morphGate",
    extra: [SWORDSMAN],
    setup: `Duel.MoveToField(Duel.CreateToken(0,${LEVEL_5}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true)`,
    turns: 1,
    plan: (m) => {
      const index =
        m.special_summons?.findIndex((c) => c.code === SWORDSMAN) ?? -1;
      if (m.type !== M.SELECT_IDLECMD || index < 0 || summoned) return null;
      summoned = true;
      return {
        type: R.SELECT_IDLECMD,
        action: I.SELECT_SPECIAL_SUMMON,
        index,
      };
    },
  });
  expect(summoned).toBe(true);
  expect(at(0, L.MZONE)).toContain(SWORDSMAN);
});
