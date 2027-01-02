// Duel reports from Discord of Dec 31 and Jan 1: the CPU's Astral Barrier against a monster that attacks twice,
// Ordeal of a Traveler's card in an online Duel, and an effect offered from the Deck. Also the Withered Hope curse with
// Reversed Remedy (user, 2027-01-01).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  B,
  I,
  L,
  M,
  MobileDuel,
  R,
} from "../../android/web/src/engine/duel.js";
import { TagDuel } from "../../android/web/src/engine/tag-duel.js";

const json = (name) =>
  JSON.parse(
    readFileSync(`android/web/public/${name}`, "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("content.json");
const id = (name) => meta.cards.find((card) => card.name === name).id;
const CARDS = [...meta.cards, ...(meta.tokenCards || [])];
const ENGINE = [json("engine-data.json"), json("scripts.json")];
const KURIBOH = id("Kuriboh");
const DECK = Array(40).fill(KURIBOH);
const START_LP = 8000;
const MAX_ANSWERS = 400;

const toField = (name, player, zone = "MZONE", position = "FACEUP_ATTACK") =>
  `Duel.MoveToField(Duel.CreateToken(${player},${id(name)}),${player},${player},LOCATION_${zone},POS_${position},true)`;
/** Lua that puts these cards on the field at the start of the first Draw Phase. */
const atStart = (...lines) =>
  `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${lines.join(" ")} end) Duel.RegisterEffect(s,0)`;

/** The answer of a player who attacks with everything and passes on the rest. */
function attackWithAll(duel, message) {
  if (message.type === M.SELECT_IDLECMD)
    return {
      type: R.SELECT_IDLECMD,
      action: message.to_bp ? I.TO_BP : I.TO_EP,
      index: null,
    };
  if (message.type === M.SELECT_BATTLECMD)
    return message.attacks.length
      ? { type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 }
      : { type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null };
  if (message.type === M.SELECT_CARD)
    return { type: R.SELECT_CARD, indicies: [0] };
  if (message.type === M.SELECT_CHAIN)
    return { type: R.SELECT_CHAIN, index: null };
  return duel.auto(message);
}

it("the CPU's Astral Barrier answers each attack of a monster that attacks twice", async () => {
  const duel = await new MobileDuel(CARDS).init(ENGINE);
  const setup = atStart(
    toField("Astral Barrier", 1, "SZONE", "FACEUP"),
    toField("Mataza the Zapper", 0),
    toField("Labyrinth Wall", 1, "MZONE", "FACEUP_DEFENSE"),
  );
  duel.start(DECK, DECK, START_LP, START_LP, 5, 5, [], [], setup);
  const repeats = [];
  for (let i = 0; i < MAX_ANSWERS && duel.pending && duel.turn <= 3; i++) {
    const message = duel.pending;
    if (message.type === M.SELECT_EFFECTYN && message.player === 1) {
      // A Spirit Barrier keeps the board the same between both attacks: only the count tells them apart.
      duel.lastEffectYes &&= {
        ...duel.lastEffectYes,
        board: duel.effectYesBoard(),
      };
      repeats.push(duel.effectYesRepeats(message));
      duel.respond({ type: R.SELECT_EFFECTYN, yes: true });
    } else duel.respond(attackWithAll(duel, message));
  }
  expect(repeats).toEqual([false, false]);
});

it("both players of an online Duel see the card Ordeal of a Traveler picked", async () => {
  const duel = await new TagDuel(CARDS).init(ENGINE);
  duel.startTag({
    teams: [[{ main: DECK, extra: [] }], [{ main: DECK, extra: [] }]],
    lp: START_LP,
    enemyLP: START_LP,
    seed: 7,
    mode: "pvp",
    passives: atStart(
      toField("Ordeal of a Traveler", 1, "SZONE", "FACEUP"),
      toField("Summoned Skull", 0),
      toField("Ordeal of a Traveler", 0, "SZONE", "FACEUP"),
      toField("Summoned Skull", 1),
    ),
  });
  const cues = [];
  for (let i = 0; i < MAX_ANSWERS && duel.pending && duel.turn <= 3; i++) {
    const message = duel.pending;
    duel.respond(
      message.type === M.SELECT_EFFECTYN
        ? { type: R.SELECT_EFFECTYN, yes: true }
        : attackWithAll(duel, message),
    );
    cues.push(...duel.visuals.splice(0));
  }
  for (const seat of [0, 1]) {
    const shown = duel
      .cuesFor(seat, cues)
      .filter((cue) => cue.kind === "reveal");
    expect(shown.length).toBeGreaterThan(0);
    expect(shown[0].cards[0].code).toBe(KURIBOH);
  }
});

it("an effect offered from the Deck or Extra Deck makes that pile glow", () => {
  const source = readFileSync("android/web/mobile.js", "utf8").replaceAll(
    "\r\n",
    "\n",
  );
  const start = source.indexOf("function reactionAnchor(entry) {");
  const body = source.slice(start, source.indexOf("\n}\n", start) + 2);
  const anchor = new Function("document", "L", `${body} return reactionAnchor`)(
    { querySelector: (selector) => selector },
    L,
  );
  const pile = (location) => anchor({ controller: 0, location, sequence: 5 });
  expect(pile(L.DECK)).toBe('[data-pile="0,deck"]');
  expect(pile(L.EXTRA)).toBe('[data-pile="0,extra"]');
  expect(pile(L.GRAVE)).toBe('[data-pile="0,grave"]');
});

// LP after 300 effect damage, a 500 LP cost and a 500 LP gain, for a run with these curses.
const CHANGES = [
  "Duel.Damage(0,300,REASON_EFFECT)",
  "Duel.PayLPCost(0,500)",
  "Duel.Recover(0,500,REASON_EFFECT)",
];
const REMEDY = { artifacts: ["cursed_reversed_remedy"] };
const HOPE = "no_recovery";
it.each([
  ["Reversed Remedy alone", { ...REMEDY }, [300, 500, -500]],
  ["with the curse", { ...REMEDY, curses: [HOPE] }, [150, 250, -500]],
  [
    "with the amplified curse",
    { ...REMEDY, curses: [HOPE], challenge_level: 2 },
    [0, 0, -500],
  ],
  [
    "with the curse and Effect Reverser, which cancels the relic",
    { ...REMEDY, curses: [HOPE, "effect_reverser"] },
    [-300, 250, 250],
  ],
  ["the curse alone", { curses: [HOPE] }, [-300, -500, 250]],
])("LP gained through Reversed Remedy: %s", async (_, run, expected) => {
  const script = execFileSync(
    "python/python.exe",
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        "base={'curses':[],'challenge_level':0,'character':0,'artifacts':[]}\n" +
        "print(passives.script(dict(base,**json.loads(sys.argv[1])),telemetry=False))",
      JSON.stringify(run),
    ],
    { encoding: "utf8" },
  );
  const duel = await new MobileDuel(CARDS).init(ENGINE);
  const changed = [];
  for (const change of CHANGES) {
    duel.start(
      DECK,
      DECK,
      START_LP,
      START_LP,
      5,
      5,
      [],
      [],
      `${atStart(change)}\n${script}`,
    );
    changed.push(duel.lp[0] - START_LP);
  }
  expect(changed).toEqual(expected);
});
