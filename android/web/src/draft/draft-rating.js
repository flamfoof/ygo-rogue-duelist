// The Elo rating of Draft Duels (user, 2026-12-30). The points are counted and saved by game/core/draft_rating.py; this
// module tells it when a set starts and who won it, and draws the number. Only Quick Match sets count (room.quick), and only up to
// the first player who reaches the set's wins: duels played after that change nothing, and leaving a set loses it.
// Used by draft-ui.js and draft-character-select.js; mobile.js supplies the saved record and the backend call.
import { roomSize, roomWins } from "../collector/collector-rules.js";

export const START_RATING = 1000;
let source = { read: () => null, send: async () => null };
// Reports already handed to the backend in this session.
const sent = new Set();
export function setDraftRatingSource(next) {
  source = next;
}
export const draftRating = () => source.read()?.rating ?? START_RATING;

// The winning seat of the set: the first to reach its wins, or whoever was left when it ended early; null while it runs.
function setWinner(room) {
  const wins = [0, 0];
  for (const { winner } of room.games || [])
    if (winner in wins && ++wins[winner] >= roomWins(room)) return winner;
  return room.phase === "complete" && [0, 1].includes(room.winner)
    ? room.winner
    : null;
}
// What a room reply {room, seat} says about its set, or null when it does not count (private room, not started, cancelled).
export function setReport({ room, seat } = {}) {
  if (
    !room?.loop ||
    !room.quick ||
    room.cancelled ||
    roomSize(room) !== 2 ||
    room.players?.length !== 2 ||
    !(room.game > 0) ||
    ![0, 1].includes(seat)
  )
    return null;
  const winner = setWinner(room);
  return {
    key: `${room.code}:${room.players[seat].id}`,
    opponent: room.players[1 - seat].elo ?? START_RATING,
    won: winner === null ? null : winner === seat,
  };
}
// Reports a set's start and its result once each; `changed` runs after the rating is saved.
export async function noteDraftSet(result, changed = () => {}) {
  const report = setReport(result);
  if (!report) return;
  const id = `${report.key}:${report.won}`;
  if (sent.has(id)) return;
  sent.add(id);
  try {
    await source.send(report);
    if (report.won !== null) changed();
  } catch (error) {
    sent.delete(id);
    console.warn("Draft rating:", error?.message || error);
  }
}
// The plain number shown on a duelist's picture.
export const ratingBadge = (rating) =>
  Number.isInteger(rating) ? `<b class="draft-elo">${rating}</b>` : "";
// The new rating and its change on the set's result screen; "" until the set is counted.
export function ratingChange(result) {
  const report = setReport(result),
    row = source.read()?.sets?.find((set) => set.key === report?.key);
  if (!row) return "";
  const up = row.change > 0;
  return `<div class="draft-elo-change ${up ? "up" : "down"}"><strong>${row.before + row.change}</strong><span>${up ? "▲ +" : "▼ −"}${Math.abs(row.change)}</span></div>`;
}
