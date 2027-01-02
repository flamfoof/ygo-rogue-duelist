// Pausing and saving Draft Onslaught rooms: the match hub's side (onslaught-save.mjs is the registry's). The hub collects
// the save votes of the players who are connected, keeps a saved duel's answer log while its clocks stand still, and
// tells the registry when everyone is connected again. `hub` is the MatchHub (hub.mjs).
import {
  SAVABLE_PHASES,
  SAVE_KEEP_MS,
} from "../../android/web/src/onslaught/onslaught-save-rules.js";

const seatsOf = ({ size }) => Array.from({ length: size }, (_, seat) => seat);

export const isSaved = (meta) => meta?.phase === "saved";

// Everyone connected agrees. One player alone may save only once all others have used up their offline time.
function agreedToSave(hub) {
  const seats = seatsOf(hub.meta),
    online = seats.filter((seat) => hub.online(seat)),
    { gone } = hub.away();
  return (
    online.every((seat) => hub.meta.saveVotes.includes(seat)) &&
    (online.length > 1 || gone.length === seats.length - 1)
  );
}

// {t:'save', agree}: a player's vote to save and close.
export async function saveVote(hub, seat, { agree }) {
  const meta = hub.meta;
  if (!meta.onslaught || !SAVABLE_PHASES.includes(meta.phase)) return;
  hub.settle();
  meta.saveVotes = (meta.saveVotes || []).filter((other) => other !== seat);
  if (agree === true) meta.saveVotes.push(seat);
  const agreed = agreedToSave(hub);
  await hub.save();
  hub.presence();
  if (agreed) await hub.post({ type: "save" });
}

// Freezes the hub for a saved room. Its storage goes when the registry would drop the save.
async function freeze(hub, summary) {
  const meta = hub.meta;
  meta.phase = summary.phase;
  meta.savedUntil = Date.now() + SAVE_KEEP_MS;
  meta.saveVotes = [];
  meta.reported = false;
  meta.told = null;
  meta.alarmAt = meta.savedUntil;
  await hub.ctx.storage.setAlarm(meta.alarmAt);
  await hub.save();
  hub.broadcast({ t: "room", phase: summary.phase, game: summary.game });
}

// The saved match goes on: everyone has the room's full reconnect time again and no clock has run meanwhile.
// The long alarm of the save is replaced by the next one apply arms.
function thaw(hub, allowance, grace) {
  const meta = hub.meta,
    now = Date.now();
  const seats = seatsOf(meta);
  meta.disconnectLeft = seats.map(() => allowance);
  meta.offlineAt = seats.map((seat) => (hub.online(seat) ? null : now));
  meta.chargedAt = seats.map(() => null);
  meta.clockAt = now + grace;
  meta.saveVotes = [];
  delete meta.savedUntil;
  meta.alarmAt = null;
}

// A seat given to a new player (room.taken counts them) starts with the full reconnect time.
function resetTakenSeats(meta, taken, allowance) {
  for (const seat of seatsOf(meta))
    if (taken[seat] !== (meta.taken?.[seat] ?? 0)) {
      meta.disconnectLeft[seat] = allowance;
      meta.chargedAt[seat] = null;
    }
  meta.taken = taken;
}

// Called by MatchHub.apply with the registry's summary. For a saved room: the promise of freezing it, and apply has
// nothing more to do. Otherwise null.
export function applySaved(hub, summary, { allowance, grace }) {
  const meta = hub.meta;
  if (!summary.onslaught) return null;
  if (summary.taken) resetTakenSeats(meta, summary.taken, allowance);
  if (summary.phase === "saved") {
    // The nudge tells the players about a request for a seat.
    return !isSaved(meta) || summary.nudge
      ? freeze(hub, summary)
      : Promise.resolve();
  }
  // The phase differs from the hub's, so apply goes on to store and tell it.
  if (isSaved(meta)) thaw(hub, allowance, grace);
  // A vote belongs to the step it was cast in.
  if (meta.phase !== summary.phase || meta.game !== summary.game)
    meta.saveVotes = [];
  return null;
}

// After a player connects: once everyone is there, the registry may go on with the saved match. Not awaited, because
// the registry is waiting for this connect.
export function reportAllBack(hub) {
  if (
    !isSaved(hub.meta) ||
    !seatsOf(hub.meta).every((seat) => hub.online(seat))
  )
    return;
  const sent = hub.post({ type: "resume" });
  hub.ctx.waitUntil?.(sent);
}

// The alarm of a saved room: drops the hub's storage once the save has expired.
export async function savedAlarm(hub) {
  const meta = hub.meta;
  if (Date.now() < meta.savedUntil) {
    meta.alarmAt = meta.savedUntil;
    await hub.ctx.storage.setAlarm(meta.alarmAt);
    return;
  }
  await hub.ctx.storage.deleteAll();
  hub.meta = null;
}
