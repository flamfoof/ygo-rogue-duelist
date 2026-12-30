// Cards that remember which player did something: they must follow the player, not the side of the field, which changes
// as the three rotate. In the Pairs order A is on side 0 in turns 1 and 2 and on side 1 in turns 4 and 5.
// Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
  OcgResponseType as R,
  SelectIdleCMDAction as I,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  attackOffering,
  duelWith,
  engine,
  find,
  passAnswer,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT] = [0, 1];
// C starts on the bench.
const BENCH = 4;
const START_LP = 8000;

const describeEngine = engine ? describe : describe.skip;

function finish(duel) {
  expect(duel.errors).toEqual([]);
  duel.destroy();
}

describeEngine("remembering a player across rotations", () => {
  it("keeps Kunai with Chain on its monster when its owner changes sides", () => {
    const duel = duelWith((d) => {
      d.addCard(0, CARDS.kunai, L.SZONE, 0, P.FACEDOWN);
      d.addCard(0, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
    });
    activate(duel, passUntil(duel, 1), CARDS.kunai, CARDS.geminiElf);
    passUntil(duel, 4);
    expect(duel.sideOf(A)).toBe(1);
    expect(find(duel, A, L.SZONE, CARDS.kunai)).toBeDefined();
    expect(find(duel, A, L.MZONE, CARDS.geminiElf).attack).toBe(2400);
    finish(duel);
  });

  it("keeps a monster taken by Brain Jacker when the taker changes sides", () => {
    const duel = duelWith((d) => {
      d.addCard(0, CARDS.brainJacker, L.MZONE, 0, P.FACEDOWN_DEFENSE);
      d.addCard(1, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
    });
    const first = passUntil(duel, 1);
    duel.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_POS_CHANGE,
      index: first.pos_changes.findIndex((c) => c.code === CARDS.brainJacker),
    });
    for (let step = duel.run(); !step.prompt.to_ep; step = duel.run())
      duel.respond(passAnswer(step.prompt));
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    passUntil(duel, 4);
    expect(find(duel, A, L.MZONE, CARDS.geminiElf)).toBeDefined();
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf)).toBeUndefined();
    finish(duel);
  });

  it("counts Swordsman from a Distant Land's turns while its user is in the fight", () => {
    const duel = duelWith((d) => {
      d.addCard(BENCH, CARDS.swordsman, L.MZONE, 0, P.FACEUP_ATTACK);
      d.addCard(1, CARDS.mysticalElf, L.MZONE, 0, P.FACEUP_DEFENSE);
    });
    attackOffering(duel, passUntil(duel, 3), 0, 4);
    // C is in the fights of turns 3, 4, 5, 6 and 9: the monster it attacked is destroyed as turn 9 ends.
    passUntil(duel, 9);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.mysticalElf)).toBeDefined();
    passUntil(duel, 10);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.mysticalElf)).toBeUndefined();
    finish(duel);
  });

  it.each([
    ["its owner's own payment", A, 1, START_LP - 1000 + 500],
    ["nothing of another player's payment", B_SEAT, 2, START_LP],
  ])("Life Absorbing Machine returns %s", (_, payer, turn, expected) => {
    const duel = duelWith((d) => {
      d.addCard(0, CARDS.lifeAbsorbing, L.SZONE, 0, P.FACEDOWN);
      d.addCard(payer, CARDS.confiscation, L.SZONE, 1, P.FACEDOWN);
    });
    let prompt = activate(duel, passUntil(duel, 1), CARDS.lifeAbsorbing);
    if (turn > 1) prompt = passUntil(duel, turn);
    activate(duel, prompt, CARDS.confiscation);
    passUntil(duel, 4);
    expect(duel.lifePoints[A]).toBe(expected);
    finish(duel);
  });
});
