// Collection > Run History: one row per finished run (user, 2026-12-25, UI ideas 70.1 and 70.2). Won or Lost, the duelist
// (opens the run card), mode and level, then victories, LP, coins and date in fixed columns, with the run's relics as
// pictures under them. Details opens the replays and the timeline inside the row; mobile.js builds those only then.
import { currentLocale } from "../core/i18n.js";
import { relicImage } from "../cosmetics/ui-art.js";
import { lpText } from "../engine/lp-cap.js";
import { coinLabel } from "../shop/coin-label.js";
import { runLength } from "./run-shape.js";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const EXPAND_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/></svg>';

// "Dec 24, 11:30"; the year only for older years.
function runDate(row, now = new Date()) {
  const seconds = row.finished_at || row.started_at;
  if (!seconds) return "Date not recorded";
  const date = new Date(seconds * 1000);
  return date.toLocaleString(currentLocale(), {
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
// Mode, level and loop, each in its own element so every one is translated by itself.
function runMode(row, content) {
  // A three-player row lists both teammates.
  const partners = (row.partners ?? [row.partner])
      .map((id) => content.characters[id]?.name || "teammate")
      .join(" and "),
    parts = [
      row.mode === "tag" ? `Tag with ${partners}` : "Solo",
      row.easy ? "Easy" : `Level ${row.challenge_level || 0}`,
    ];
  if (row.loop) parts.push(`Loop ${row.loop + 1}`);
  return parts.map((part) => `<span>${esc(part)}</span>`).join(" · ");
}
// The run's relics in the order it got them, each once (×2 for copies); a tap shows the effect (mobile.js 'route-relic').
// Relics of a mod that is not installed any more are left out.
function runRelics(row, content) {
  const owned = row.artifacts || [],
    known = [...new Set(owned)].filter(
      (id) => content.artifacts[id] && content.artifactInfo[id],
    );
  if (!known.length) return "";
  return `<div class="run-relics">${known
    .map((id) => {
      const copies = owned.filter((other) => other === id).length;
      return `<button type="button" class="run-relic" data-do="route-relic" data-relic="${esc(id)}" aria-label="${esc(content.artifacts[id][0])}"><img loading="lazy" decoding="async" src="${relicImage(content.artifactInfo[id].art)}" alt="">${copies > 1 ? `<span>×${copies}</span>` : ""}</button>`;
    })
    .join("")}</div>`;
}
const runNumber = (label, value) =>
  `<span><small>${label}</small><b>${value}</b></span>`;

// index: the row's place in the history, which the run card and Details buttons send back.
export function runRowMarkup(row, index, content) {
  const duelist = content.characters[row.character],
    won = row.result === "complete";
  return `<article class="panel run-history-row ${won ? "run-won" : "run-lost"}"><b class="run-result">${won ? "Won" : "Lost"}</b><button class="run-history-card" data-do="run-card-view" data-index="${index}" aria-label="View run card"><img loading="lazy" src="assets/${duelist?.sprite}" alt="">${EXPAND_ICON}</button><div class="run-name"><h2>${esc(duelist?.name || "Unknown character")}</h2><p>${runMode(row, content)}</p>${row.loss?.text ? `<p>${esc(row.loss.text)}</p>` : ""}</div><div class="run-numbers">${runNumber("Victories", `${row.round || 0} / ${runLength(row)}`)}${runNumber("LP", lpText(row.lp || 0))}${runNumber("Coins", coinLabel(row.gold))}</div><time>${runDate(row)}</time><button type="button" class="run-details-button" data-do="run-details" data-index="${index}" aria-expanded="false">Details</button>${runRelics(row, content)}<div class="run-details" hidden></div></article>`;
}
// Opens or closes the details of the row `button` belongs to; markup() builds them the first time.
export function toggleRunDetails(button, markup) {
  const box = button.closest(".run-history-row").querySelector(".run-details");
  if (!box.innerHTML) box.innerHTML = markup();
  box.hidden = !box.hidden;
  button.setAttribute("aria-expanded", String(!box.hidden));
}
