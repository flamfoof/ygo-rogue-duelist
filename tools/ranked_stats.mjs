// Prints the totals of ranked play (Draft Duels from Quick Match): matches in the last 24 hours, the highest believable
// rating, the average one and every character's wins. Full matches, not single duels. The server keeps totals only, never
// who played (multiplayer/cloudflare/ranked-stats.mjs).
//   runtime/ai/node.exe tools/ranked_stats.mjs
// The maintainer's token is read from multiplayer/cloudflare/.admin-token (not in git).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = async (file) =>
  (await readFile(path.join(ROOT, file), "utf8")).replace(/^\uFEFF/, "");

async function fetchReport() {
  const { signalingUrl } = JSON.parse(
    await read("android/web/public/multiplayer-config.json"),
  );
  const token = (await read("multiplayer/cloudflare/.admin-token")).trim();
  const answer = await fetch(`${signalingUrl}/v3/admin`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ranked: true }),
  });
  const report = await answer.json();
  if (!answer.ok) throw Error(report.error || `HTTP ${answer.status}`);
  return report;
}

function print(report, names) {
  const { rating } = report;
  console.log(`Ranked play since ${new Date(report.since).toLocaleString()}`);
  console.log(`Matches in the last 24 hours: ${report.last24h}`);
  console.log(`Matches since the start: ${report.matches}`);
  console.log(`Highest rating: ${rating.highest ?? "none yet"}`);
  console.log(
    `Average rating: ${rating.average ?? "none yet"} (last ${rating.matches} matches)`,
  );
  if (rating.ignored.length)
    console.log(`Left out as not believable: ${rating.ignored.join(", ")}`);
  console.table(
    Object.entries(report.characters)
      .sort(([, a], [, b]) => b.won - a.won)
      .map(([id, { won, lost }]) => ({
        character: names[id]?.name || `#${id}`,
        won,
        lost,
        "win rate": `${Math.round((100 * won) / (won + lost))}%`,
      })),
  );
}

print(
  await fetchReport(),
  JSON.parse(await read("android/web/public/content.json")).characters,
);
