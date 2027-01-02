// The Draft tab of the Stats screen (user, 2027-01-02): what it asks the server and how it shows the totals.
import { afterEach, expect, test, vi } from "vitest";
import {
  draftResults,
  draftTotalsMarkup,
  fetchDraftStats,
} from "../../android/web/src/draft/draft-stats.js";

afterEach(() => vi.unstubAllGlobals());

test("asks the Draft server, and says when it cannot answer", async () => {
  const fetchMock = vi.fn(async () => Response.json({ matches: 3 }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await fetchDraftStats()).toEqual({ matches: 3 });
  const [url, options] = fetchMock.mock.calls[0];
  expect(new URL(url).pathname).toBe("/v2/draft/ranked");
  expect(options.body).toBe("{}");
  vi.stubGlobal("fetch", async () => new Response("", { status: 400 }));
  await expect(fetchDraftStats()).rejects.toThrow("temporarily unavailable");
});

test("shows the numbers, and a dash for a rating nobody has yet", () => {
  const html = draftTotalsMarkup({
    matches: 12,
    last24h: 5,
    rating: { highest: 1180, average: null },
  });
  expect(html.match(/<h2>(.*?)<\/h2>/g)).toEqual([
    "<h2>12</h2>",
    "<h2>5</h2>",
    `<h2>${(1180).toLocaleString()}</h2>`,
    "<h2>–</h2>",
  ]);
});

test("turns the server's results into table rows", () => {
  expect(draftResults({ 0: { won: 2, lost: 1 } })).toEqual({ 0: [2, 1] });
});
