// The Draft tab of the Stats screen (user, 2027-01-02): ranked play, which is Draft Duels from Quick Match, counted in
// full matches. The Draft server keeps totals only, never who played (multiplayer/cloudflare/ranked-stats.mjs).
import { servers } from "../core/servers.js";

// Milliseconds before the request gives up.
const FETCH_TIMEOUT = 10000;

/** The totals: {since, matches, last24h, rating: {highest, average}, characters: {number: {won, lost}}}. */
export async function fetchDraftStats() {
  // Plain text, like the other room requests: a JSON content type would cost a preflight request.
  const response = await fetch(`${servers.rooms}/v2/draft/ranked`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "{}",
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!response.ok) throw Error("Draft stats are temporarily unavailable.");
  return response.json();
}

/** The four numbers above the duelists. A rating nobody has yet shows as a dash. */
export function draftTotalsMarkup({ matches, last24h, rating }) {
  return `<div class="global-stats-grid">${[
    ["Matches played", matches],
    ["Matches in the last 24 hours", last24h],
    ["Highest rating", rating.highest],
    ["Average rating", rating.average],
  ]
    .map(
      ([label, value]) =>
        `<section class="panel"><h2>${value == null ? "–" : Number(value).toLocaleString()}</h2><p>${label}</p></section>`,
    )
    .join("")}</div>`;
}

/** {number: [won, lost]}, the shape the CPU tables of the Stats screen read. */
export const draftResults = (characters) =>
  Object.fromEntries(
    Object.entries(characters).map(([id, { won, lost }]) => [id, [won, lost]]),
  );
