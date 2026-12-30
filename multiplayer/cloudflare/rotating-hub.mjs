// Rotating 1v1v1 Draft: who the match hub (hub.mjs MatchHub) waits for, and what being away or slow costs there.
// Only the two duelists act, vote and run clocks; the third player watches and being away costs them nothing.
// - Away when their next duel starts: they forfeit that duel, DROP_GRACE after they left.
// - Away during their duel until their reconnect time is used up, or out of turn time: they lose that duel.
// - Away at the Draft Screen or deck building until their reconnect time is used up: the registry picks and builds for
//   them (collector.mjs playForAbsent), so the two others go on.
// Nothing happens while all three are away. Before the first duel the usual Draft rules apply.
// `meta` is the hub's state row; meta.rotating.duelists the two room seats of the current duel.
import { DROP_GRACE } from "./hub.mjs";

// Extra time before the first turn clock of a duel: the clients are still showing how the last one ended.
export const NEXT_DUEL_GRACE = 15000;
const DRAFT_PHASES = ["picking", "drafting"];

export const rotatingStarted = (meta) => !!meta?.rotating && meta.game > 0;
// The current duel's two seats, or null outside a rotating duel.
export const duelistsOf = (meta) =>
  meta?.rotating && meta.phase === "duel" ? meta.rotating.duelists : null;

const isAway = (meta, seat) => meta.offlineAt[seat] !== null;

function awaitedSeats(meta) {
  if (meta.offlineAt.every((at) => at !== null)) return [];
  if (meta.phase === "duel") return meta.rotating.duelists;
  return DRAFT_PHASES.includes(meta.phase)
    ? meta.offlineAt
        .map((_, seat) => seat)
        .filter((seat) => !meta.excused?.includes(seat))
    : [];
}

// When an away player's absence counts. Time up to chargedAt is already off disconnectLeft.
function absentAt(meta, seat) {
  const leftAt = meta.offlineAt[seat],
    grace = leftAt + DROP_GRACE;
  if (meta.phase === "duel" && leftAt <= meta.startedAt) return grace;
  return (
    Math.max(grace, meta.chargedAt[seat] ?? 0) +
    Math.max(0, meta.disconnectLeft[seat])
  );
}

// The times at which someone's absence will count.
export const absenceDeadlines = (meta) =>
  awaitedSeats(meta)
    .filter((seat) => isAway(meta, seat))
    .map((seat) => absentAt(meta, seat));

// What the registry has to hear now: a lost duel, players to play for between duels, or null.
export function rotatingReport(meta, now = Date.now()) {
  const absent = awaitedSeats(meta).filter(
    (seat) => isAway(meta, seat) && absentAt(meta, seat) <= now,
  );
  if (meta.phase !== "duel")
    return absent.length ? { type: "absent", seats: absent } : null;
  const lost = meta.rotating.duelists.map(
    (seat) => absent.includes(seat) || meta.turnLeft[seat] <= 0,
  );
  if (!lost.includes(true)) return null;
  return {
    type: "game",
    // Both lost: a draw.
    winner: lost.includes(false) ? lost.indexOf(false) : 2,
    reason: absent.length ? "Player away" : "Turn timer expired",
  };
}
