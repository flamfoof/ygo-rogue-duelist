// Each hex curse in a simulated three-player duel: the stated effect on the cursed player only, nothing in the next
// game, and two clients that stay identical. Skipped when the engine has not been built.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attacks,
  duelWith,
  engine,
  find,
  handSize,
  passAnswer,
  passUntil,
} from "./onslaught-script.mjs";
import {
  loadEngine,
  maybeReverse,
  randomAnswer,
  randomGame,
} from "./onslaught-engine.mjs";
import { firstDifference } from "./onslaught-lockstep.mjs";

const [A, B_SEAT, C] = [0, 1, 2];
const SIDE = [0, 1, 4];
const ELF_ATTACK = 1900;

const hexed = (seat, curse, setup) =>
  duelWith(setup, { curses: [{ seat, curse }] });
const board =
  (...cards) =>
  (duel) => {
    for (const [seat, code, location, position] of cards)
      duel.addCard(SIDE[seat], code, location, 0, position);
  };
const elf = (seat) => [seat, CARDS.geminiElf, L.MZONE, P.FACEUP_ATTACK];
const attackValue = (duel, seat) =>
  find(duel, seat, L.MZONE, CARDS.geminiElf).attack;

function finish(duel) {
  expect(duel.errors).toEqual([]);
  duel.destroy();
}

// C attacks B's empty field on turn 3; returns B's LP afterwards.
function directAttack(duel) {
  attacks(duel, passUntil(duel, 3));
  duel.respond({ type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 });
  passUntil(duel, 4);
  return duel.lifePoints[B_SEAT];
}

const describeEngine = engine ? describe : describe.skip;

describeEngine("hex curses in a duel", () => {
  it("Cracked Blade takes 200 ATK from the cursed player's monsters only", () => {
    const duel = hexed(A, "frailty", board(elf(A), elf(B_SEAT)));
    passUntil(duel, 1);
    expect(attackValue(duel, A)).toBe(ELF_ATTACK - 200);
    expect(attackValue(duel, B_SEAT)).toBe(ELF_ATTACK);
    // It follows the player to the other side of the field: turn 4 is A against C.
    passUntil(duel, 4);
    expect(attackValue(duel, A)).toBe(ELF_ATTACK - 200);
    finish(duel);
  });

  it("Open Wound raises battle damage taken by half", () => {
    const wounded = hexed(B_SEAT, "exposed", board(elf(C)));
    expect(directAttack(wounded)).toBe(8000 - ELF_ATTACK * 1.5);
    finish(wounded);
    // The attacker's own curse does not change what they deal.
    const other = hexed(C, "exposed", board(elf(C)));
    expect(directAttack(other)).toBe(8000 - ELF_ATTACK);
    finish(other);
  });

  it("Shadow Toll takes 100 LP at the end of each of the cursed player's turns", () => {
    const duel = hexed(B_SEAT, "tax");
    passUntil(duel, 2);
    expect(duel.lifePoints).toEqual([8000, 8000, 8000]);
    passUntil(duel, 3);
    expect(duel.lifePoints).toEqual([8000, 7900, 8000]);
    // B takes turn 6 next; the other turns cost nothing.
    passUntil(duel, 6);
    expect(duel.lifePoints).toEqual([8000, 7900, 8000]);
    passUntil(duel, 7);
    expect(duel.lifePoints).toEqual([8000, 7800, 8000]);
    finish(duel);
  });

  it("Thin Ranks starts the cursed player with 1 card fewer", () => {
    const facing = hexed(B_SEAT, "short_handed");
    passUntil(facing, 1);
    expect([handSize(facing, A), handSize(facing, B_SEAT)]).toEqual([6, 4]);
    finish(facing);
    // C first comes on the board on turn 3, and draws there.
    const sitting = hexed(C, "short_handed");
    passUntil(sitting, 3);
    expect(handSize(sitting, C)).toBe(5);
    finish(sitting);
  });

  it("Hand Limiter lowers the hand limit to 4", () => {
    const duel = hexed(A, "hand_limiter");
    passUntil(duel, 2);
    expect(handSize(duel, A)).toBe(4);
    finish(duel);
  });

  it("Spell Jammer makes the cursed player pay 300 LP for a Spell", () => {
    const goblin = [A, CARDS.upstartGoblin, L.SZONE, P.FACEDOWN];
    const duel = hexed(A, "spell_jammer", board(goblin));
    activate(duel, passUntil(duel, 1), CARDS.upstartGoblin);
    expect(duel.lifePoints).toEqual([7700, 9000, 8000]);
    finish(duel);
  });

  it("Trap Jammer makes the cursed player pay 300 LP for a Trap, not for a Spell", () => {
    const duel = hexed(
      A,
      "trap_jammer",
      board([A, CARDS.gravityBind, L.SZONE, P.FACEDOWN]),
    );
    activate(duel, passUntil(duel, 1), CARDS.gravityBind);
    expect(duel.lifePoints[A]).toBe(7700);
    finish(duel);
  });

  it("applies on top of the seat's relics", () => {
    // Stands in for a relic script (draft_relics.onslaught_setup): +100 ATK for the monsters of the seat on side 0.
    const relic =
      "local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD) e:SetCode(EFFECT_UPDATE_ATTACK) e:SetTargetRange(LOCATION_MZONE,0) e:SetValue(100) Duel.RegisterEffect(e,0)";
    const duel = duelWith(board(elf(A)), {
      relicScripts: [relic, "", ""],
      curses: [{ seat: A, curse: "frailty" }],
    });
    passUntil(duel, 1);
    expect(attackValue(duel, A)).toBe(ELF_ATTACK + 100 - 200);
    finish(duel);
  });

  it("is gone in a game without the hex", () => {
    const duel = duelWith(board(elf(A)));
    passUntil(duel, 2);
    expect(attackValue(duel, A)).toBe(ELF_ATTACK);
    expect(handSize(duel, A)).toBe(6);
    expect(duel.lifePoints).toEqual([8000, 8000, 8000]);
    finish(duel);
  });

  it("keeps two clients identical", async () => {
    const engines = [engine, await loadEngine()];
    const curses = [
      { seat: A, curse: "short_handed" },
      { seat: A, curse: "hand_limiter" },
      { seat: B_SEAT, curse: "tax" },
      { seat: B_SEAT, curse: "exposed" },
      { seat: C, curse: "frailty" },
      { seat: C, curse: "spell_jammer" },
      { seat: C, curse: "trap_jammer" },
    ];
    for (let seed = 1; seed <= 6; seed++) {
      const order = seed % 2 ? "pairs" : "circle";
      const games = engines.map((e) => randomGame(e, seed, order, { curses }));
      const difference = firstDifference(
        games.map(({ duel }) => duel),
        (step, copy) => {
          const { duel, random } = games[copy];
          maybeReverse(duel, random);
          return randomAnswer(step.prompt, random, engines[copy].cardData);
        },
      );
      expect(difference).toBeNull();
      expect(
        games[0].duel.errors.filter((e) => !e.includes("c50122883")),
      ).toEqual([]);
      games.forEach(({ duel }) => duel.destroy());
    }
  }, 300000);
});
