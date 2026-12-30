// The host's links in a three-player Tag room: one per guest over one hub socket, each with its own numbering.
import { describe, expect, it } from "vitest";
import { TeamPeer } from "../../android/web/src/multiplayer/tag-team-peer.js";

// Joins peers the way the room hub does (multiplayer/cloudflare/hub.mjs): the host names a seat, guests reach the host.
function wire(peers) {
  const queue = [];
  peers.forEach((peer, seat) => {
    Object.assign(peer, { seat, players: 3, closed: false });
    peer.request = async () => ({});
    peer.connectHub();
    peer.hub.stop();
    peer.hub = {
      isOpen: true,
      rtt: 0,
      ping() {},
      stop() {},
      send(text) {
        const [address, to] = /^\{"to":([12]),/.exec(text) || [];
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

describe("three-player Tag links", () => {
  it("keeps the guests apart and reaches all of them at once", () => {
    const inbox = [[], [], []],
      states = [];
    const peers = [0, 1, 2].map(
      (seat) =>
        new TeamPeer("http://localhost:1", {
          onMessage: (payload, from) => inbox[seat].push([payload, from]),
          onState: (state, detail, from) => {
            if (seat === 0 && state === "connected") states.push(from);
          },
        }),
    );
    const [host, one, two] = peers,
      flush = wire(peers);
    host.hubMessage(JSON.stringify({ hub: "welcome", peers: [1, 2] }));
    flush();
    expect(states).toEqual([1, 2]);

    host.send("both");
    host.send("second only", 2);
    one.send("from one");
    two.send("from two");
    flush();
    expect(inbox[0]).toEqual([
      ["from one", 1],
      ["from two", 2],
    ]);
    expect(inbox[1].map(([payload]) => payload)).toEqual(["both"]);
    expect(inbox[2].map(([payload]) => payload)).toEqual([
      "both",
      "second only",
    ]);
    peers.forEach((peer) => peer.suspend());
  });
});
