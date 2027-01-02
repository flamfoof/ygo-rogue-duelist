// TeamPeer: the link of a Tag room of any size, used by tag-session.js. With two players it is TagPeer unchanged. In a
// three- or four-player room every guest talks to the host through the room hub (hub.mjs TagHub): a guest keeps its one TagPeer
// link, and the host holds one numbered link per guest over its single hub socket.
import { parseRemote } from "../core/safe-json.js";
import { TagPeer } from "./tag-peer.js";

const LINK_CHECK = 2000; // ms between two resend checks of a guest link

// The host's link to one guest. It has TagPeer's numbering, acknowledgements and resends, but no socket of its own.
class GuestLink extends TagPeer {
  constructor(team, seat, { onState, onMessage }) {
    super(team.endpoint, {
      relayOnly: true,
      onState: (state, detail) => onState(state, detail, seat),
      onMessage: (payload) => onMessage(payload, seat),
    });
    this.seat = 0;
    this.touchedAt = Infinity; // the team's own link keeps the room alive
    this.hub = {
      send: (text) =>
        team.hub?.send(
          text === "check" ? `check:${seat}` : `{"to":${seat},${text.slice(1)}`,
        ),
      ping: () => team.hub?.ping(),
      get isOpen() {
        return !!team.hub?.isOpen;
      },
      get rtt() {
        return team.hub?.rtt;
      },
    };
  }
  start() {
    this.closed = false;
    clearInterval(this.ticker);
    this.ticker = setInterval(() => this.tick(), LINK_CHECK);
  }
  suspend() {
    this.closed = true;
    this.linked = false;
    clearInterval(this.ticker);
    clearTimeout(this.ackTimer);
    this.ackTimer = null;
  }
}

export class TeamPeer extends TagPeer {
  // Callbacks as TagPeer's, with the guest's seat as the last argument when the host hears from one of several guests.
  constructor(endpoint, callbacks = {}) {
    super(endpoint, callbacks);
    this.callbacks = callbacks;
    this.links = null;
  }
  get largeTeam() {
    return this.players > 2;
  }
  // The other seats of a large room, as the host numbers them.
  get guestSeats() {
    return Array.from({ length: this.players - 1 }, (_, i) => i + 1);
  }
  connectHub() {
    if (this.largeTeam) this.relayOnly = true;
    if (this.largeTeam && this.seat === 0) {
      this.links ??= new Map(
        this.guestSeats.map((seat) => [
          seat,
          new GuestLink(this, seat, this.callbacks),
        ]),
      );
      for (const link of this.links.values()) link.start();
    }
    super.connectHub();
  }
  hubMessage(text) {
    if (!this.links) {
      super.hubMessage(text);
      return;
    }
    let packet;
    try {
      packet = parseRemote(text);
    } catch {
      return;
    }
    if (!packet || typeof packet !== "object") return;
    if (packet.hub === "peer") this.guestOnline(packet.seat, packet.online);
    else if (this.links.has(packet.from)) {
      this.heardAt = Date.now();
      this.links.get(packet.from).frame(packet);
    } else {
      super.hubMessage(text);
      if (packet.hub === "welcome")
        for (const seat of this.links.keys())
          this.guestOnline(seat, packet.peers?.includes(seat));
    }
  }
  guestOnline(seat, online) {
    const link = this.links.get(seat);
    if (online) link?.announce();
    else link?.linkDown();
  }
  hubClosed(code) {
    super.hubClosed(code);
    for (const link of this.links?.values() || []) link.linkDown();
  }
  // To one guest, or to everyone who has linked. A guest who has not is sent a full view once they do.
  send(payload, seat = null) {
    if (!this.links) {
      super.send(payload);
      return;
    }
    if (seat !== null) this.links.get(seat).send(payload);
    else
      for (const link of this.links.values())
        if (link.peerSid) link.send(payload);
  }
  stats() {
    if (!this.links) return super.stats();
    const links = [...this.links.values()];
    return {
      route: this.route,
      rtt: this.rtt(),
      linked: links.every((link) => link.linked),
      backlog: links.reduce((sum, link) => sum + link.outbox.length, 0),
    };
  }
  suspend() {
    for (const link of this.links?.values() || []) link.suspend();
    super.suspend();
  }
}
