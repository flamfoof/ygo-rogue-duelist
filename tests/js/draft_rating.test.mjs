// When a Draft set counts for the Elo rating (user, 2026-12-30), and what the screens show.
import { expect, it, vi } from "vitest";
import {
  draftRating,
  noteDraftSet,
  ratingBadge,
  ratingChange,
  setDraftRatingSource,
  setReport,
} from "../../android/web/src/draft/draft-rating.js";

const games = (...winners) =>
  winners.map((winner, i) => ({ game: i + 1, winner }));
const room = (fields) => ({
  code: "K7QZ9",
  loop: true,
  quick: true,
  phase: "picking",
  game: 1,
  target: 3,
  players: [
    { id: "a", elo: 1000 },
    { id: "b", elo: 1100 },
  ],
  games: [],
  ...fields,
});
const won = (fields, seat = 0) => setReport({ room: room(fields), seat })?.won;

it("changes nothing while the set runs", () => {
  expect(won({ games: games(0, 1, 0, 2) })).toBeNull();
});

it("counts the set once a player has three wins", () => {
  const decided = { phase: "decided", winner: 0, games: games(0, 1, 0, 0) };
  expect(won(decided)).toBe(true);
  expect(won(decided, 1)).toBe(false);
});

it("ignores the duels played after the set", () => {
  const later = games(0, 0, 0, 1, 1, 1, 1);
  expect(won({ target: 6, games: later })).toBe(true);
  expect(won({ target: 6, games: later, phase: "complete", winner: 1 })).toBe(
    true,
  );
});

it("counts leaving a running set as a loss", () => {
  const left = { phase: "complete", winner: 1, games: games(0, 0) };
  expect(won(left)).toBe(false);
  expect(won(left, 1)).toBe(true);
});

it("leaves out private rooms, 2v2, cancelled rooms and rooms before the first duel", () => {
  expect(setReport({ room: room({ quick: undefined }), seat: 0 })).toBeNull();
  expect(setReport({ room: room({ size: 4 }), seat: 0 })).toBeNull();
  expect(setReport({ room: room({ cancelled: true }), seat: 0 })).toBeNull();
  expect(setReport({ room: room({ game: 0 }), seat: 0 })).toBeNull();
  expect(setReport({ room: null, seat: 0 })).toBeNull();
});

it("treats an opponent on an older version as 1000", () => {
  const players = [{ id: "a" }, { id: "b" }];
  expect(setReport({ room: room({ players }), seat: 0 }).opponent).toBe(1000);
});

it("reports a result once and shows the change", async () => {
  let record = null;
  const send = vi.fn(async ({ key }) => {
    record = { rating: 1020, sets: [{ key, before: 1000, change: 20 }] };
  });
  setDraftRatingSource({ read: () => record, send });
  expect(draftRating()).toBe(1000);
  const result = { room: room({ games: games(0, 0, 0) }), seat: 0 },
    changed = vi.fn();
  expect(ratingChange(result)).toBe("");
  await noteDraftSet(result, changed);
  await noteDraftSet(result, changed);
  expect(send).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(ratingChange(result)).toContain(
    "<strong>1020</strong><span>▲ +20</span>",
  );
  expect(ratingBadge(1020)).toBe('<b class="draft-elo">1020</b>');
  expect(ratingBadge(undefined)).toBe("");
});
