// Players thought the Duel was stuck in their Battle Phase when no monster could attack any more: it only waits for Main
// Phase 2 or the End Phase (flags of 2027-01-01). Those buttons stand out then (_27-boss-reveal.scss). Used by mobile.js.

/** True when it is your turn to act in the Battle Phase and none of your monsters can attack (any more). */
export function attacksSpent(pending, M) {
  return (
    pending?.type === M.SELECT_BATTLECMD &&
    pending.player === 0 &&
    !pending.attacks?.length
  );
}
