// Final Countdown's turns left, shown under the turn number on the duel screen (mobile.js countdownChips).
// The activation turn counts as turn 1, so the last turn shows 1. A count longer than the printed 20 (three- or
// four-player Tag, long-countdown.js) is red and its tooltip says why.
import { PRINTED_COUNTDOWN } from "../engine/long-countdown.js";

const URGENT_TURNS = 3;
const THREE_PLAYER_COUNTDOWN = 30;

// One chip for each counting effect in `countdowns` ({player, turn}) at turn `turn`; "" when none counts.
export function finalCountdownChips(
  countdowns,
  turn,
  turns = PRINTED_COUNTDOWN,
) {
  if (!countdowns?.length) return "";
  const long = turns > PRINTED_COUNTDOWN,
    players = turns > THREE_PLAYER_COUNTDOWN ? "four" : "three",
    reason = long ? ` · ${turns} turns with ${players} players` : "";
  const chips = countdowns.map(({ player, turn: started }) => {
    const left = Math.max(0, turns - (turn - started)),
      mine = player === 0,
      label = `Final Countdown (${mine ? "yours" : "opponent"}): ${left} turns left${reason}`,
      classes = `${mine ? "own" : "enemy"}${long ? " long" : ""}${left <= URGENT_TURNS ? " urgent" : ""}`;
    return `<span class="final-countdown ${classes}" title="${label}" aria-label="${label}"><i aria-hidden="true">⌛</i>${left}</span>`;
  });
  return chips.join("");
}
