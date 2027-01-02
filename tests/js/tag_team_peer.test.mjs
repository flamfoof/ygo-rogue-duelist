// The host's links in a three- or four-player Tag room: one per guest over one hub socket, each with its own numbering.
import { describe, expect, it } from "vitest";
import { TeamPeer } from "../../android/web/src/multiplayer/tag-team-peer.js";

// Joins peers the way the room hub does (multiplayer/cloudflare/hub.mjs): the host names a seat, guests reach the host.
function wire(peers) {
  const queue = [];
  peers.forEach((peer, seat) => {
    Object.assign(peer, { seat, players: peers.length, closed: false });
    peer.request = async () => ({});
    peer.connectHub();
    peer.hub.stop();
    peer.hub = {
      isOpen: true,
      rtt: 0,
      ping() {},
      stop() {},
      send(text) {
        const [address, to] = /^\{"to":([123]),/.exec(text) || [];
        queue.push(
          seat
            ? [0, text.slice(0, -1) + `,"from":${seat}}`]
            : [Number(to), "{" + text.slice(address.length)],
        );
        return true;
      },
    };
  });
  return () => {
    while (queue.length) {
      const [seat, frame] = queue.shift();
      peers[seat].hubMessage(frame);
    }
  };
}

describe.each([3, 4])("the links of a %i-player Tag room", (size) => {
  it("keeps the guests apart and reaches all of them at once", () => {
    const seats = Array.from({ length: size }, (_, seat) => seat),
      guests = seats.slice(1),
      last = size - 1,
      inbox = seats.map(() => []),
      states = [];
    const peers = seats.map(
      (seat) =>
        new TeamPeer("http://localhost:1", {
          onMessage: (payload, from) => inbox[seat].push([payload, from]),
          onState: (state, detail, from) => {
            if (seat === 0 && state === "connected") states.push(from);
          },
        }),
    );
    const [host] = peers,
      flush = wire(peers);
    host.hubMessage(JSON.stringify({ hub: "welcome", peers: guests }));
    flush();
    expect(states).toEqual(guests);

    host.send("all");
    host.send("last only", last);
    for (const seat of guests) peers[seat].send("from " + seat);
    flush();
    expect(inbox[0]).toEqual(guests.map((seat) => ["from " + seat, seat]));
    for (const seat of guests)
      expect(inbox[seat].map(([payload]) => payload)).toEqual(
        seat === last ? ["all", "last only"] : ["all"],
      );
    peers.forEach((peer) => peer.suspend());
  });
});
