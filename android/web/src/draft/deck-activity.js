// The AFK check of a Draft Quick Match (user, 2027-01-01): a player who changes no card for room.idleTime while building a
// deck, without pressing Ready, loses the match. The Worker decides (collector.mjs idleTimeUp); this module tells it about
// deck changes and says when to warn the player.

// Changes are reported at most this often. The last one always arrives, a little later at worst, and a late report only
// gives the player more time.
const REPORT_EVERY = 60000;
const RETRY_AFTER = 5000;
// The warning shows for this long before the match is lost.
export const WARN_BEFORE = 60000;

export class DeckActivity {
  // send: reports a change to the Worker; returns a promise.
  constructor(send) {
    this.send = send;
    this.reset();
  }
  // A new deck-building phase: nothing to report yet.
  reset(phase = null) {
    this.phase = phase;
    this.changed = false;
    this.reportedAt = null;
    this.nextReport = 0;
  }
  // The player changed a card.
  note(now) {
    this.changed = true;
    this.report(now);
  }
  // Sends a waiting change once it may go out. now: the Worker's clock.
  report(now) {
    if (!this.changed || now < this.nextReport) return;
    const phase = this.phase,
      before = this.reportedAt;
    this.changed = false;
    this.reportedAt = now;
    this.nextReport = now + REPORT_EVERY;
    Promise.resolve(this.send()).catch(() => {
      if (this.phase !== phase) return;
      this.changed = true;
      this.reportedAt = before;
      this.nextReport = now + RETRY_AFTER;
    });
  }
  // Milliseconds until the match is lost, once that is close enough for the warning; otherwise null.
  warning(room, seat, now) {
    if (!room?.idleTime || !room.editedAt || room.ready?.[seat]) return null;
    const last = Math.max(room.editedAt[seat] || 0, this.reportedAt || 0),
      left = last + room.idleTime - now;
    return left <= WARN_BEFORE ? left : null;
  }
}
