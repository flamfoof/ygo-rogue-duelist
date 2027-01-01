// The LP limit (android/web/src/engine/lp-cap.js): 1,000,000 LP, the same as ATK and DEF. A player who reaches it stays
// there and shows ∞; one LP below, damage counts as usual.
import { expect, it } from "vitest";
import { LP_CAP, lpText } from "../../android/web/src/engine/lp-cap.js";
import { STAT_CAP } from "../../android/web/src/engine/stat-cap.js";
import { playCase } from "./helpers/block_duel.mjs";

const NOTHING = { script: "", text: "" };
const DAMAGE = 500;
// Your LP after gaining `gain` LP from `lp`, then taking damage.
async function lpAfter(lp, gain) {
  const { e, after, errors } = await playCase(
    {
      you: { lp },
      event: `Duel.Recover(tp,${gain},REASON_EFFECT) Duel.BreakEffect() Duel.AdjustInstantly() Duel.Damage(tp,${DAMAGE},REASON_EFFECT)`,
    },
    NOTHING,
  );
  e.destroy();
  expect(errors).toEqual([]);
  return after.you.lp;
}

it("is the same as the ATK and DEF limit, shown as ∞", () => {
  expect(LP_CAP).toBe(STAT_CAP);
  expect([lpText(LP_CAP - 1), lpText(LP_CAP)]).toEqual(["999999", "∞"]);
});

it("holds a player who reaches it", async () => {
  expect(await lpAfter(8000, 5 * LP_CAP)).toBe(LP_CAP);
  expect(await lpAfter(LP_CAP - 100, 100)).toBe(LP_CAP);
});

it("leaves a player just below it alone", async () => {
  expect(await lpAfter(LP_CAP - 101, 100)).toBe(LP_CAP - 1 - DAMAGE);
});
