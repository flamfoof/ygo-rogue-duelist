// Lucky Chance with the monsters of the Midnight Games booster that toss one coin: a right call draws 1 card.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attackOffering,
  duelWith,
  engine,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

const LUCKY_CHANCE = 96012004;
const TIME_WIZARD = 71625222;
const GODDESS_OF_WHIM = 67959180;
const NAMELESS_HOURFAE = 190000602;
const GRANDMOTHER_MIDNIGHT = 190000606;
const describeEngine = engine ? describe : describe.skip;

const monster = (duel, side, code) =>
  duel.addCard(side, code, L.MZONE, 0, P.FACEUP_ATTACK);
const fixCoin = (duel, side) =>
  duel.lua(`
  local e=Effect.GlobalEffect()
  e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
  e:SetCode(EFFECT_TOSS_COIN_CHOOSE)
  e:SetOperation(function() Duel.SetCoinResult(${side}) end)
  Duel.RegisterEffect(e,0)
`);
const cardsDrawn = (duel) =>
  duel.messages
    .filter(({ type, player }) => type === M.DRAW && player === 0)
    .reduce((total, { drawn }) => total + drawn.length, 0);

// How many more cards the player draws with Lucky Chance face-up than without it. The player always calls heads.
function extraDraws(setup, play, coin) {
  const [without, withTrap] = [false, true].map((trap) => {
    const duel = duelWith((d) => {
      if (trap) d.addCard(0, LUCKY_CHANCE, L.SZONE, 0, P.FACEUP);
      setup(d);
      fixCoin(d, coin);
    });
    play(duel);
    expect(duel.errors).toEqual([]);
    return cardsDrawn(duel);
  });
  return withTrap - without;
}

const MONSTERS = [
  [
    "Time Wizard",
    (d) => monster(d, 0, TIME_WIZARD),
    (d) => activate(d, passUntil(d, 1), TIME_WIZARD),
  ],
  [
    "Goddess of Whim",
    (d) => monster(d, 0, GODDESS_OF_WHIM),
    (d) => activate(d, passUntil(d, 1), GODDESS_OF_WHIM),
  ],
  [
    "Hourfae Without a Name",
    (d) => d.addCard(0, NAMELESS_HOURFAE, L.HAND),
    (d) => summon(d, passUntil(d, 1), NAMELESS_HOURFAE),
  ],
  [
    "Grandmother Midnight",
    (d) => {
      d.addCard(0, GRANDMOTHER_MIDNIGHT, L.MZONE, 0, P.FACEUP_DEFENSE);
      monster(d, 1, CARDS.geminiElf);
    },
    (d) => attackOffering(d, passUntil(d, 2), GRANDMOTHER_MIDNIGHT, 3),
  ],
];

describeEngine("Lucky Chance in Midnight Games", () => {
  it.each(MONSTERS)("answers the coin of %s", (_, setup, play) => {
    expect(extraDraws(setup, play, "COIN_HEADS")).toBe(1);
    expect(extraDraws(setup, play, "COIN_TAILS")).toBe(0);
  });
});
