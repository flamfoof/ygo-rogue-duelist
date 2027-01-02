// Final Countdown in a Tag duel counts 10 turns more for every player above two (30 with three, 40 with four;
// docs/online-ideas/tag-3v3.md), the Time Limit curse with it. The card change is Draft Onslaught's (onslaught-scripts.js). Imported by engine.js.
import {
  COUNTDOWN_GLOBAL,
  onslaughtScript,
} from "../onslaught/onslaught-scripts.js";

const FINAL_COUNTDOWN_SCRIPT = "c95308449.lua";
export const PRINTED_COUNTDOWN = 20;
const TURNS_PER_EXTRA_PLAYER = 10;

// The turns Final Countdown needs in a duel with these teams (tagTeams as engine.js takes them; null is one a side).
export const countdownTurns = (teams) =>
  PRINTED_COUNTDOWN +
  TURNS_PER_EXTRA_PLAYER * Math.max(0, (teams?.[0]?.length ?? 1) - 2);

// What a duel of that length loads: the card scripts, and the Lua to run before any card is used ("" for 20 turns).
export function countdownRules(scripts, turns) {
  if (turns === PRINTED_COUNTDOWN) return { scripts, rule: "" };
  return {
    scripts: {
      ...scripts,
      [FINAL_COUNTDOWN_SCRIPT]: onslaughtScript(
        FINAL_COUNTDOWN_SCRIPT,
        scripts[FINAL_COUNTDOWN_SCRIPT],
      ),
    },
    rule: `${COUNTDOWN_GLOBAL}=${turns}`,
  };
}
