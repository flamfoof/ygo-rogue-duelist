// Missed Discord reports of Dec 29-30, 2026: Let's Go Gambling tossed a winning coin again, the CPU played a Field Spell
// over its own, and Moth LV1 (optional climb, also "Petit Moth" on the field).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MobileDuel } from "../../android/web/src/engine/duel.js";
import { M, L, R, I } from "../../android/web/src/engine/engine.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const cards = [...meta.cards, ...(meta.tokenCards || [])];
const id = (name) => cards.find((card) => card.name === name).id;
const START_LP = 8000,
  DECK_SIZE = 40,
  FIELD_ZONE = 5,
  MAX_PROMPTS = 200;
const TYPE_FIELD = 0x80000;
const RETRY_TOSS_PROMPT = 0x7f34a1; // game/relics/artifact_effects.py, retry_toss
const PETIT_MOTH = id("Petit Moth"),
  COCOON = id("Cocoon of Evolution"),
  MOTH_LV1 = id("Moth LV1"),
  MOTH_LV2 = id("Moth LV2");
const gambling = execFileSync(
  path.join(ROOT, "python/python.exe"),
  [
    "-B",
    "-c",
    "import sys;sys.path.insert(0,'game');import game_path;game_path.install();import artifact_effects\n" +
      "print(artifact_effects.effect('retry_toss',0))",
  ],
  { cwd: ROOT, encoding: "utf8" },
);
const duel = await new MobileDuel(cards).init([
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
]);

const deckOf = (...names) =>
  Array.from({ length: DECK_SIZE }, (_, i) => id(names[i % names.length]));
const endTurn = { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
// Plays until the end of turn `turns`; player 0 only ends turns, `seen` gets each prompt with the answer it is given.
function play(deck, { script = "", turns, seen, answer = () => null }) {
  duel.start(deckOf("Kuriboh"), deck, START_LP, START_LP, 5, 5, [], [], script);
  for (let i = 0; i < MAX_PROMPTS && duel.pending && duel.turn <= turns; i++) {
    const prompt = duel.pending,
      own = prompt.player === 0 && prompt.type === M.SELECT_IDLECMD,
      response = answer(prompt) || (own ? endTurn : duel.auto());
    seen?.(prompt, response);
    duel.respond(response);
  }
}
const atStart = (phase, body) =>
  `do local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|${phase}) s:SetOperation(function(e) e:Reset() ${body} end) Duel.RegisterEffect(s,0) end`;

describe("Let's Go Gambling", () => {
  it("tosses again only after tails", () => {
    // The engine's seed is fixed: drawing a few random numbers first gives each game its own toss.
    const answers = { heads: new Set(), tails: new Set() };
    for (let game = 0; game < 12; game++)
      play(deckOf("Kuriboh"), {
        script: `${gambling}\n${atStart("PHASE_DRAW", `for i=1,${game} do Duel.GetRandomNumber(1,6) end Duel.TossCoin(0,1)`)}`,
        turns: 1,
        answer: (prompt) =>
          Number(prompt.description) === RETRY_TOSS_PROMPT ? duel.auto() : null,
        seen: (prompt, response) => {
          if (Number(prompt.description) === RETRY_TOSS_PROMPT)
            answers[duel.lastCoin.results[0] ? "heads" : "tails"].add(
              response.yes,
            );
        },
      });
    expect([...answers.heads]).toEqual([false]);
    expect([...answers.tails]).toEqual([true]);
  });
});

describe("the CPU's own Field Spell", () => {
  const replaced = (deck) => {
    const swaps = [];
    play(deck, {
      turns: 6,
      seen: (prompt, response) => {
        if (
          prompt.player !== 1 ||
          prompt.type !== M.SELECT_IDLECMD ||
          response.action !== I.SELECT_ACTIVATE
        )
          return;
        const code = prompt.activates[response.index].code,
          old = duel.query(1, L.SZONE)[FIELD_ZONE]?.code;
        if (duel.data[code].type & TYPE_FIELD)
          swaps.push([old && duel.name(old), duel.name(code)]);
      },
    });
    return swaps;
  };
  it("an effect Field Spell is not replaced by one that only boosts", () => {
    const swaps = replaced(
      deckOf("Gravekeeper's Spy", "Necrovalley", "Gemini Elf", "Sogen"),
    );
    expect(swaps.length).toBeGreaterThan(0); // it still plays the first one
    expect(swaps.filter(([old]) => old === "Necrovalley")).toEqual([]);
  });
});

describe("Moth LV1", () => {
  const onField = `Duel.MoveToField(Duel.CreateToken(0,${MOTH_LV1}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) Duel.SendtoDeck(Duel.CreateToken(0,${MOTH_LV2}),0,0,REASON_RULE)`;
  const mine = () =>
    duel
      .query(0, L.MZONE)
      .filter((card) => card?.code)
      .map((card) => card.code);
  // The climb is offered in player 0's second turn (turn 3): `yes` answers it.
  const climb = (yes) => {
    let offered = false;
    play(deckOf("Kuriboh"), {
      script: atStart("PHASE_DRAW", onField),
      turns: 3,
      answer: (prompt) => {
        if (prompt.player !== 0) return { ...duel.auto() };
        if (prompt.type === M.SELECT_EFFECTYN && prompt.code === MOTH_LV1) {
          offered = true;
          return { type: R.SELECT_EFFECTYN, yes };
        }
        if (prompt.type === M.SELECT_CHAIN && prompt.selects?.length) {
          offered = true;
          return { type: R.SELECT_CHAIN, index: yes ? 0 : null };
        }
        return null;
      },
    });
    return { offered, field: mine() };
  };
  it("climbs to Moth LV2 only when its player wants to", () => {
    expect(climb(true)).toMatchObject({ offered: true, field: [MOTH_LV2] });
    expect(climb(false)).toMatchObject({ offered: true, field: [MOTH_LV1] });
  });
  it("is also Petit Moth while face-up on the field, and nowhere else", () => {
    const check = `local c=Duel.CreateToken(0,${MOTH_LV1}) local h=Duel.CreateToken(0,${MOTH_LV1}) Duel.SendtoHand(h,0,REASON_RULE) Duel.MoveToField(c,0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) if c:IsCode(${PETIT_MOTH}) and c:IsCode(${MOTH_LV1}) and not h:IsCode(${PETIT_MOTH}) then Duel.SetLP(1,1234) end`;
    play(deckOf("Kuriboh"), {
      script: atStart("PHASE_DRAW", check),
      turns: 1,
    });
    expect(duel.lp[1]).toBe(1234);
  });
  it("Cocoon of Evolution can be equipped to it", () => {
    let offered = false;
    play(deckOf("Kuriboh"), {
      script: atStart(
        "PHASE_DRAW",
        `${onField} Duel.SendtoHand(Duel.CreateToken(0,${COCOON}),0,REASON_RULE)`,
      ),
      turns: 1,
      seen: (prompt) => {
        offered ||= !!prompt.activates?.some((card) => card.code === COCOON);
      },
    });
    expect(offered).toBe(true);
  });
});
