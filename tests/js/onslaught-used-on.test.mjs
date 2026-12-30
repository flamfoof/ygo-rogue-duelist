// A card used on one player's monster keeps dealing with that player, not with whoever its user faces now.
// Pairs turns: 1 A v B, 2 B v A, 3 C v B, 4 A v C, 5 C v A, 6 B v C, 7 A v B, 8 B v A.
// Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attackOffering,
  duelWith,
  engine,
  find,
  flipSummon,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];
const BENCH = 4;
const SIDE = [0, 1, BENCH];
const ELF_ATTACK = 1900;

const board =
  (...cards) =>
  (duel) => {
    for (const [seat, code, location, sequence, position] of cards)
      duel.addCard(SIDE[seat], code, location, sequence, position);
  };
const spell = (seat, code) => [seat, code, L.SZONE, 0, P.FACEDOWN];
const monster = (seat, code, position = P.FACEUP_ATTACK, sequence = 0) => [
  seat,
  code,
  L.MZONE,
  sequence,
  position,
];
const elf = (seat) => monster(seat, CARDS.geminiElf);

function finish(duel) {
  expect(duel.errors).toEqual([]);
  duel.destroy();
}

const describeEngine = engine ? describe : describe.skip;

describeEngine("cards used on one player's monster", () => {
  it("Snatch Steal heals only the player the monster was taken from", () => {
    const duel = duelWith(board(spell(A, CARDS.snatchSteal), elf(B_SEAT)));
    activate(duel, passUntil(duel, 1), CARDS.snatchSteal, CARDS.geminiElf);
    passUntil(duel, 3);
    expect(duel.lifePoints).toEqual([8000, 9000, 8000]);
    // Turn 5 is C against A: C did not lose the monster.
    passUntil(duel, 6);
    expect(duel.lifePoints).toEqual([8000, 9000, 8000]);
    finish(duel);
  });

  it("Brain Jacker heals only the player the monster was taken from", () => {
    const duel = duelWith(
      board(monster(A, CARDS.brainJacker, P.FACEDOWN_DEFENSE), elf(B_SEAT)),
    );
    flipSummon(duel, passUntil(duel, 1), CARDS.brainJacker, CARDS.geminiElf);
    passUntil(duel, 6);
    expect(duel.lifePoints).toEqual([8000, 8500, 8000]);
    finish(duel);
  });

  it("Falling Down hurts its user only in that player's turns", () => {
    const duel = duelWith(
      board(
        spell(A, CARDS.fallingDown),
        monster(A, CARDS.archfiendSoldier),
        elf(B_SEAT),
      ),
    );
    activate(duel, passUntil(duel, 1), CARDS.fallingDown, CARDS.geminiElf);
    passUntil(duel, 6);
    expect(duel.lifePoints).toEqual([7200, 8000, 8000]);
    finish(duel);
  });

  it("Kiseitai heals only in the turns of the player whose monster it holds", () => {
    const duel = duelWith(
      board(monster(A, CARDS.kiseitai, P.FACEDOWN_DEFENSE), elf(B_SEAT)),
    );
    attackOffering(duel, passUntil(duel, 2), 0, 3);
    passUntil(duel, 7);
    expect(duel.lifePoints).toEqual([8000, 8000, 8000]);
    // Turn 8 is B's next turn against A.
    passUntil(duel, 8);
    expect(duel.lifePoints[A]).toBe(8000 + ELF_ATTACK / 2);
    finish(duel);
  });

  it("Blast Sphere goes off in that monster's controller's next turn", () => {
    const duel = duelWith(
      board(monster(A, CARDS.blastSphere, P.FACEDOWN_DEFENSE), elf(B_SEAT)),
    );
    attackOffering(duel, passUntil(duel, 2), 0, 3);
    passUntil(duel, 5);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf)).toBeDefined();
    expect(duel.lifePoints).toEqual([8000, 8000, 8000]);
    // Turn 6 is B against C: the player who set the Sphere sits out.
    passUntil(duel, 6);
    expect(duel.lifePoints).toEqual([8000, 8000 - ELF_ATTACK, 8000]);
    expect(find(duel, B_SEAT, L.GRAVE, CARDS.geminiElf)).toBeDefined();
    expect(find(duel, A, L.GRAVE, CARDS.blastSphere)).toBeDefined();
    finish(duel);
  });
});
