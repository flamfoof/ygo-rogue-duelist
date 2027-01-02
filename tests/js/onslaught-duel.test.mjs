// Equip Cards whose owner sits out, and the driver's pending question. Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  activate,
  duelWith,
  engine,
  find,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];

// Puts an Equip Card on A's side and a Gemini Elf on B's.
const equipBoard = (equip) => (duel) => {
  duel.addCard(0, equip, L.SZONE, 0, P.FACEDOWN);
  duel.addCard(1, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
};

const describeEngine = engine ? describe : describe.skip;

describeEngine("an Equip Card whose owner sits out", () => {
  it("keeps a flat ATK boost on a monster that is still fighting", () => {
    const duel = duelWith(equipBoard(CARDS.axeOfDespair));
    activate(duel, passUntil(duel, 1), CARDS.axeOfDespair, CARDS.geminiElf);
    passUntil(duel, 3);
    expect(duel.benches[0]).toBe(A);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(2900);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("pauses a calculated ATK change until the owner returns", () => {
    // Megamorph halves the ATK while its controller has more Life Points than the opponent.
    const duel = duelWith((d) => {
      equipBoard(CARDS.megamorph)(d);
      d.lua("Debug.SetPlayerInfo(1,4000,5,1)");
      d.lifePoints[B_SEAT] = 4000;
    });
    activate(duel, passUntil(duel, 1), CARDS.megamorph, CARDS.geminiElf);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(950);
    passUntil(duel, 3);
    expect(duel.benches[0]).toBe(A);
    expect(find(duel, B_SEAT, L.MZONE, CARDS.geminiElf).attack).toBe(1900);
    expect(duel.errors).toEqual([]);
    passUntil(duel, 4);
    expect(duel.benches[0]).toBe(B_SEAT);
    expect(C).not.toBe(duel.benches[0]);
    duel.destroy();
  });
});

describeEngine("asking the duel what it is waiting for", () => {
  it("gives the same question again until it is answered", () => {
    const duel = duelWith(() => {});
    const first = passUntil(duel, 2);
    const messages = duel.messages.length;
    expect(duel.run().prompt).toBe(first);
    expect(duel.messages).toHaveLength(messages);
    duel.destroy();
  });
});
