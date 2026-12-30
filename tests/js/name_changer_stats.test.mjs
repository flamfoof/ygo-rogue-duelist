// Name Changer and the relics that raise "Dark Magician" or Toon monsters (Schokifresse, GitHub PR 27): the ATK forecast
// for a card in the hand and the ATK in the deck editor, against the ATK the monster has in the real core.
import { expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MobileDuel, M, L } from "../../android/web/src/engine/duel.js";
import { smartContext } from "../../android/web/src/ai/smart_policy.js";
import { deckStats } from "../../android/web/src/relics/feedback-ui.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (p) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const START_LP = 8000;
const DECK_SIZE = 40;
const MAX_PROMPTS = 40; // more than the prompts before the first Main Phase
const SET_DARK_MAGICIAN = 0x10a2;
const SET_TOON = 0x62;

// [relic, Name Changer's pick (null: not owned), card, its ATK in the duel]
const CASES = [
  ["mage", null, "Celtic Guardian", 1400],
  ["mage", SET_DARK_MAGICIAN, "Celtic Guardian", 2000],
  ["mage", null, "Skilled Dark Magician", 2500],
  ["immortal_dark_magic", null, "Celtic Guardian", 1400],
  ["immortal_dark_magic", SET_DARK_MAGICIAN, "Celtic Guardian", 2000],
  ["toon_kingdom", null, "Celtic Guardian", 1400],
  ["toon_kingdom", SET_TOON, "Celtic Guardian", 1900],
  // "Toon" in its name, but a Normal Monster
  ["toon_kingdom", null, "Toon Alligator", 800],
];
const cardNamed = (name) => meta.cards.find((c) => c.name === name);
const runs = CASES.map(([relic, pick, name]) => ({
  artifacts: pick ? [relic, "name_changer"] : [relic],
  name_changes: pick ? [pick] : [],
  curses: [],
  challenge_level: 0,
  character: 0,
  loop: 0,
  round: 1,
  lp: START_LP,
  pool: [cardNamed(name).id],
  card_mods: {},
}));
// Each run's duel script and the relic facts the client's forecasts read, as the campaign writes them.
const campaign = JSON.parse(
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        "runs=json.loads(sys.stdin.read())\n" +
        "print(json.dumps([[passives.script(dict(r),telemetry=False),passives.ai_modifiers(dict(r))] for r in runs],default=str))",
    ],
    {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 1 << 26,
      input: JSON.stringify(runs),
    },
  ),
);
const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
]);

it.each(CASES.map((c, i) => [...c, i]))(
  "%s, Name Changer %s: %s shows %i ATK",
  (relic, pick, name, attack, i) => {
    const card = cardNamed(name);
    const [script, modifiers] = campaign[i];
    const deck = Array(DECK_SIZE).fill(card.id);
    // One copy is on the field from the start, the others are drawn.
    const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() Duel.MoveToField(Duel.CreateToken(0,${card.id}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) end) Duel.RegisterEffect(s,0)`;
    duel.start(
      deck,
      deck,
      START_LP,
      START_LP,
      5,
      5,
      [],
      [],
      `${hook}\n${script}`,
    );
    duel.aiModifiers = modifiers;
    for (
      let n = 0;
      n < MAX_PROMPTS && duel.pending?.type !== M.SELECT_IDLECMD;
      n++
    )
      duel.respond(duel.auto());

    const fielded = duel.query(0, L.MZONE).find((c) => c?.code === card.id);
    expect(fielded.attack, "in the duel").toBe(attack);
    const held = duel.query(0, L.HAND).find(Boolean);
    const forecast = smartContext(duel, 0, L).projectedAttack(
      { ...held, controller: 0, location: L.HAND, sequence: 0 },
      { equips: false },
    );
    expect(forecast, "in the hand").toBe(attack);
    expect(
      deckStats(card, runs[i], 0, meta.artifactInfo)[0],
      "in the deck editor",
    ).toBe(attack);
  },
);
