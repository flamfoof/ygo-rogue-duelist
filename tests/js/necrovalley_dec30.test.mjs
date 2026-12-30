// Necrovalley plays its official text (user, 2026-12-30; Konami Q&A 14586, 10812, 12283, 13660 and 23646): it negates every
// effect that moves a card out of the Graveyard, also one that moves the card itself. Each card runs with and without it in
// the real duel engine.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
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
const ELF = id("Mystical Elf");
const NECROVALLEY = id("Necrovalley");
const DECK = 40;
const LP = 8000;
const START_HAND = 3; // below the hand limit, so nothing is discarded in the End Phase

const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  {
    ...json("android/web/public/scripts.json"),
    [`c${NECROVALLEY}.lua`]: read(
      "third_party/CardScripts/official/c47355498.lua",
    ),
  },
]);
const OPPONENT = 1;
const ZONES = {
  graveyard: L.GRAVE,
  hand: L.HAND,
  deck: L.DECK,
  monsters: L.MZONE,
  backrow: L.SZONE,
};
const TURNS = 3; // up to our next Standby Phase

/** Plays TURNS turns with every optional effect used, and returns the zone the card ends up in. setup: Lua run in the first
 * Standby Phase, with `c` as player 0's card. */
function endsIn(code, setup) {
  duel.start(
    Array(DECK).fill(ELF),
    Array(DECK).fill(ELF),
    LP,
    LP,
    START_HAND,
    START_HAND,
    [],
    [],
    `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE|PHASE_STANDBY) s:SetOperation(function(e) e:Reset() local c=Duel.CreateToken(0,${code}) ${setup} end) Duel.RegisterEffect(s,0)`,
  );
  for (let i = 0; i < 500 && duel.pending && duel.turn <= TURNS; i++) {
    const m = duel.pending;
    if (m.type === M.SELECT_EFFECTYN)
      duel.respond({ type: R.SELECT_EFFECTYN, yes: true });
    else if (m.type === M.SELECT_CHAIN && m.selects.length)
      duel.respond({ type: R.SELECT_CHAIN, index: 0 });
    else if (m.type === M.SELECT_IDLECMD)
      duel.respond({ type: R.SELECT_IDLECMD, action: I.TO_EP, index: null });
    else if (m.type === M.SELECT_BATTLECMD)
      duel.respond({ type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
  return Object.keys(ZONES).find((zone) =>
    duel.query(0, ZONES[zone]).some((card) => card?.code === code),
  );
}
const summon = (code, player) =>
  `Duel.MoveToField(${code},${player},${player},LOCATION_MZONE,POS_FACEUP_ATTACK,true)`;
const toHand = "Duel.SendtoHand(c,0,REASON_RULE)";
const sentToGrave = `${toHand} Duel.SendtoGrave(c,REASON_EFFECT)`;
const discardedByThem = `${toHand} Duel.SendtoGrave(c,REASON_EFFECT,0,${OPPONENT})`;
const destroyedByThem = `${summon("c", 0)} Duel.Destroy(c,REASON_EFFECT,LOCATION_GRAVE,${OPPONENT})`;
const target = `${summon(`Duel.CreateToken(1,${ELF})`, OPPONENT)} `;
const CARDS = [
  ["Sinister Serpent", sentToGrave],
  ["Return Zombie", sentToGrave],
  ["Cockroach Knight", sentToGrave],
  ["Outstanding Dog Marron", sentToGrave],
  ["Sword of Deep-Seated", sentToGrave],
  ["Regenerating Mummy", discardedByThem],
  ["Roc from the Valley of Haze", discardedByThem],
  ["Fear from the Dark", discardedByThem],
  ["Despair from the Dark", discardedByThem],
  ["Twin-Headed Behemoth", destroyedByThem],
  ["Vampire Lord", destroyedByThem],
  ["Gernia", destroyedByThem],
  ["Sacred Phoenix of Nephthys", destroyedByThem],
  ["Dark Necrofear", target + destroyedByThem],
  ["Archfiend of Gilfer", target + sentToGrave],
];

describe.each(CARDS)("%s", (cardName, setup) => {
  // Return Zombie needs an empty hand.
  const prepare =
    cardName === "Return Zombie"
      ? "local w=Effect.GlobalEffect() w:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) w:SetCode(EVENT_PHASE_START|PHASE_STANDBY) w:SetOperation(function() Duel.SendtoDeck(Duel.GetFieldGroup(0,LOCATION_HAND,0),nil,0,REASON_RULE) end) Duel.RegisterEffect(w,0) "
      : "";
  it("leaves the Graveyard without Necrovalley", () => {
    expect(endsIn(id(cardName), prepare + setup)).toMatch(
      /hand|deck|monsters|backrow/,
    );
  });
  it.each([
    ["your", 0],
    ["the opponent's", OPPONENT],
  ])("stays there under %s Necrovalley", (_, player) => {
    const field = `Duel.MoveToField(Duel.CreateToken(${player},${NECROVALLEY}),${player},${player},LOCATION_FZONE,POS_FACEUP,true) `;
    expect(endsIn(id(cardName), field + prepare + setup)).toBe("graveyard");
  });
});

it("plays the official text", () => {
  expect(json("assets/data/pre-errata.json").cards[NECROVALLEY]).toBe(
    undefined,
  );
});
