// Two randomized cards of the 2027-01-01 flags that could not be used, in the duel engine:
//  - "when your opponent's monster attacks this face-down Defense Position card: ..." never triggered;
//  - "Tribute 1 Dragon monster; draw 3 cards" kept the DEF rule of the card its Tribute came from (Burst Breath).
import fs from "node:fs";
import { expect, it } from "vitest";
import {
  B,
  I,
  L,
  M,
  MobileDuel,
  R,
} from "../../android/web/src/engine/duel.js";

const read = (path) =>
  fs
    .readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
    .replace(/^\uFEFF/, "");
const json = (path) => JSON.parse(read(path));

const CARD = 191999302;
const STONE = 13039848; // Giant Soldier of Stone 1300/2000
const SHIELD_DRAGON = 33064647; // One-Eyed Shield Dragon 700/1300
const OPENING_HAND = 5;
const MAX_PROMPTS = 200;
const TYPE = { spell: 2, effectMonster: 0x21 };

const meta = json("android/web/public/content.json");
const engineData = json("android/web/public/engine-data.json");
const scripts = {
  ...json("android/web/public/scripts.json"),
  "randomizer.lua": read("assets/data/randomizer/randomizer.lua"),
};

async function duelWith(type, effect) {
  const duel = await new MobileDuel([...meta.cards, ...meta.tokenCards]).init([
    engineData,
    scripts,
  ]);
  const monster = type !== TYPE.spell;
  duel.cards.set(CARD, {
    id: CARD,
    name: "Randomized",
    desc: "",
    type: monster ? "Effect Monster" : "Spell Card",
  });
  duel.data = {
    ...duel.data,
    [CARD]: {
      ...duel.data[STONE],
      code: CARD,
      type,
      ...(monster ? {} : { level: 0, attribute: 0, race: "0" }),
    },
  };
  duel.scripts[`c${CARD}.lua`] =
    `if not Randomizer then Duel.LoadScript("randomizer.lua") end\nlocal s,id=GetID()\n` +
    `s.rand={slot="${monster ? "m_main" : "s_normal"}",frame="${monster ? "effect" : ""}",effects={${effect}}}\n` +
    `function s.initial_effect(c) Randomizer.BuildReal(c,s,id) end`;
  return duel;
}

/** Runs `setup` (Lua) at the first Draw Phase, then asks answer(prompt) until it returns "stop"; the rest is automatic. */
function play(duel, setup, answer) {
  duel.start(
    Array(40).fill(STONE),
    Array(40).fill(STONE),
    8000,
    8000,
    OPENING_HAND,
    12345,
    [],
    [],
    `local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_DRAW)
     e:SetOperation(function() e:Reset() ${setup} end) Duel.RegisterEffect(e,0)`,
    OPENING_HAND,
  );
  for (let i = 0; i < MAX_PROMPTS && duel.pending && !duel.finished; i++) {
    const reply = answer(duel.pending);
    if (reply === "stop") break;
    duel.respond(reply || duel.auto());
  }
  expect(duel.errors).toEqual([]);
}

it("redirects an attack on the face-down card to another of the opponent's monsters", async () => {
  const duel = await duelWith(
    TYPE.effectMonster,
    `{conds={{k="ancient_lamp_attacked_facedown"}},costs={},acts={{k="ancient_lamp_redirect"}},limits={{k="opt"}},others={}}`,
  );
  const field = (p, code, position) =>
    `Duel.MoveToField(Duel.CreateToken(${p},${code}),${p},${p},LOCATION_MZONE,${position},true)`;
  let asked = false;
  play(
    duel,
    [
      field(0, CARD, "POS_FACEDOWN_DEFENSE"),
      field(1, STONE, "POS_FACEUP_ATTACK"),
      field(1, STONE, "POS_FACEUP_ATTACK"),
    ].join(" "),
    (m) => {
      if (duel.turn > 2) return "stop";
      if (m.type === M.SELECT_IDLECMD)
        return {
          type: R.SELECT_IDLECMD,
          action: duel.turn === 2 && m.to_bp ? I.TO_BP : I.TO_EP,
          index: null,
        };
      if (m.type === M.SELECT_BATTLECMD)
        return asked || !m.attacks.length
          ? "stop"
          : {
              type: R.SELECT_BATTLECMD,
              action: B.SELECT_BATTLE,
              index: 0,
            };
      if (m.player !== 0) return null;
      if (m.type === M.SELECT_EFFECTYN) {
        asked = true;
        return { type: R.SELECT_EFFECTYN, yes: true };
      }
      if (m.type === M.SELECT_CHAIN && m.selects.length) {
        asked = true;
        return { type: R.SELECT_CHAIN, index: 0 };
      }
      return null;
    },
  );
  expect(asked).toBe(true);
  // The two attackers fought each other; the attacked card is still there.
  expect(duel.query(1, L.MZONE).filter(Boolean)).toHaveLength(0);
  expect(duel.query(0, L.MZONE).filter(Boolean)).toHaveLength(1);
});

it("asks only for the Tribute its text names", async () => {
  const duel = await duelWith(
    TYPE.spell,
    `{conds={},costs={{k="tribute_sel",n=1,side="you",zone="mzone",kind="monster",race=RACE_DRAGON,save_attack=true,ensure_def=true,filter="1 Dragon monster"}},acts={{k="draw",n=3}},limits={},others={}}`,
  );
  let playable = null;
  play(
    duel,
    `Duel.MoveToField(Duel.CreateToken(0,${SHIELD_DRAGON}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true)
     Duel.SendtoHand(Duel.CreateToken(0,${CARD}),0,REASON_RULE)`,
    (m) => {
      if (m.type !== M.SELECT_IDLECMD) return null;
      playable = m.activates.some((card) => card.code === CARD);
      return "stop";
    },
  );
  expect(playable).toBe(true);
});
