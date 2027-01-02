// Discord and itch.io reports of 2027-01-01: cards discarded together leave the hand faster and faster.
import { describe, expect, it } from "vitest";
import { discardShare } from "../../android/web/src/duel/summon-pace.js";
import { L } from "../../android/web/src/engine/duel.js";

const REASON_DISCARD = 0x4000;
const discard = {
  kind: "move",
  reason: REASON_DISCARD,
  from: { location: L.HAND },
  to: { location: L.GRAVE },
};

describe("cards discarded together", () => {
  it("doubles the speed with every further card, down to a visible flight", () => {
    const shares = [0, 1, 2, 3, 5].map((count) =>
      discardShare(discard, Array(count).fill(discard)),
    );
    expect(shares).toEqual([1, 1 / 2, 1 / 4, 1 / 8, 1 / 8]);
  });
  it("starts again after anything else and leaves other moves alone", () => {
    expect(discardShare(discard, [discard, { kind: "chain" }])).toBe(1);
    expect(discardShare({ ...discard, reason: 0 }, [discard])).toBe(1);
  });
});
