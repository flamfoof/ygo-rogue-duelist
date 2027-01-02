// Equip Cards whose owner sits out, and the driver's pending question. Skipped when the engine has not been built (tools/onslaught_engine/README.md).
import { describe, expect, it } from "vitest";
import { BENCHES } from "../../android/web/src/onslaught/onslaught-duel.js";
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
  handSize,
  passUntil,
} from "./onslaught-script.mjs";

const [A, B_SEAT, C] = [0, 1, 2];
// A sits out while B attacks C.
const BENCHED_TURN = 6;
const DECK_SIZE = 30;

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

  it("keeps piercing, against the player being attacked", () => {
    const duel = duelWith((d) => {
      equipBoard(CARDS.bigBangShot)(d);
      d.addCard(BENCHES[0], CARDS.mysticalElf, L.MZONE, 0, P.FACEUP_DEFENSE);
    });
    activate(duel, passUntil(duel, 1), CARDS.bigBangShot, CARDS.geminiElf);
    const prompt = passUntil(duel, BENCHED_TURN);
    expect(duel.benches[0]).toBe(A);
    const before = [...duel.lifePoints];
    attackOffering(duel, prompt, null, BENCHED_TURN + 1);
    // Gemini Elf with 1900 + 400 ATK against Mystical Elf's 2000 DEF.
    expect(before.map((lp, seat) => lp - duel.lifePoints[seat])).toEqual([
      0, 0, 300,
    ]);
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

describeEngine("the opening hand of a player who starts off the board", () => {
  it.each([3, 4])("can be played in a duel of %i", (players) => {
    const spells = {
      main: Array(DECK_SIZE).fill(CARDS.upstartGoblin),
      extra: [],
    };
    const duel = duelWith(() => {}, { decks: Array(players).fill(spells) });
    const played = new Set();
    for (let turn = 1; played.size < players; turn++) {
      const prompt = passUntil(duel, turn),
        seat = duel.sides[prompt.player];
      expect(prompt.activates).toHaveLength(handSize(duel, seat));
      played.add(seat);
    }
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
