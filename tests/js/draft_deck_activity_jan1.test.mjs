// The Quick Match AFK check on the client (deck-activity.js; user, 2027-01-01).
import { expect, it, vi } from "vitest";
import { DeckActivity } from "../../android/web/src/draft/deck-activity.js";

const START = 1_000_000;
const room = { idleTime: 300000, editedAt: [START, START], ready: [] };

it("reports a change at once, later ones at most once a minute, and never loses the last", () => {
  const send = vi.fn(() => Promise.resolve()),
    activity = new DeckActivity(send);
  activity.note(START);
  activity.note(START + 1000);
  expect(send).toHaveBeenCalledTimes(1);
  activity.report(START + 59999);
  expect(send).toHaveBeenCalledTimes(1);
  activity.report(START + 60000);
  expect(send).toHaveBeenCalledTimes(2);
  activity.report(START + 200000);
  expect(send).toHaveBeenCalledTimes(2);
});

it("sends a failed report again", async () => {
  const send = vi
      .fn()
      .mockRejectedValueOnce(Error("offline"))
      .mockResolvedValue(),
    activity = new DeckActivity(send);
  activity.note(START);
  await new Promise((done) => setTimeout(done));
  expect(activity.reportedAt).toBeNull();
  activity.report(START + 5000);
  expect(send).toHaveBeenCalledTimes(2);
});

it("warns in the last minute, and a change clears the warning", () => {
  const activity = new DeckActivity(() => Promise.resolve());
  expect(activity.warning(room, 0, START + 239999)).toBeNull();
  expect(activity.warning(room, 0, START + 250000)).toBe(50000);
  activity.note(START + 250000);
  expect(activity.warning(room, 0, START + 250000)).toBeNull();
  expect(
    activity.warning({ ...room, ready: [true] }, 0, START + 290000),
  ).toBeNull();
  expect(activity.warning({ ready: [] }, 0, START + 290000)).toBeNull();
});
