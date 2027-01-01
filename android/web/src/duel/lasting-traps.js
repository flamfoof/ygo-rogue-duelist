// Traps that go to the Graveyard but keep working for the opponent's next 3 turns, so the duel can show the turns left
// (Sir Klackles, Discord 2026-12-30). duel.js reports the resolved links and new turns; mobile.js draws the chips beside
// the Final Countdown ones. The opponent's own turn counts when the Trap was activated in it, as in the card scripts.
const LASTING_TRAPS = new Set([
  57728570, // Crush Card Virus
  35027493, // Deck Devastation Virus
]);
const OPPONENT_TURNS = 3;

// list: [{code, player, left}] of the Traps still working. A resolved Trap of this kind joins it.
export function trapResolved(list, { code, player }) {
  return LASTING_TRAPS.has(code)
    ? [...list, { code, player, left: OPPONENT_TURNS }]
    : list;
}
// `endedPlayer`'s turn is over: the Traps of the other player lose a turn, and those without one left are done.
export function turnEnded(list, endedPlayer) {
  return list
    .map((trap) =>
      trap.player === endedPlayer ? trap : { ...trap, left: trap.left - 1 },
    )
    .filter((trap) => trap.left > 0);
}
// One chip per Trap: its picture and the turns left, in the colours of the Final Countdown chips.
export function lastingTrapChips(list, { image, name, esc }) {
  return list
    .map(({ code, player, left }) => {
      const mine = player === 0,
        title = esc(
          `${name(code)} (${mine ? "yours" : "opponent"}): ${left} turns left`,
        );
      return `<span class="final-countdown lasting-trap ${mine ? "own" : "enemy"}" title="${title}" aria-label="${title}"><img src="${esc(image(code))}" alt="">${left}</span>`;
    })
    .join("");
}
