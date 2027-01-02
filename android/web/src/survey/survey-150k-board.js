// The results page of the 150K player Christmas poll: the 50K survey's page (user, 2027-01-02: "use the results page from
// the 50k poll thing") without its suggestions, plus podiums for packs, curses, loadouts and sleeves. Hovering or tapping
// an answer shows its place and votes, and what a relic or curse does. Shown inside the Deep Dive window (deep-dive.js).
import { t, currentLanguage } from "../core/i18n.js";
import { countryName, esc } from "./survey-common.js";
import { answerEffect, answerPicture } from "./survey-150k-data.js";
import { num, percent, voteCount } from "./survey-150k-format.js";
import { drawMap, RAMP_CSS } from "./survey-150k-map.js";

const DISCORD = "https://discord.gg/QD36Q3VG7F";
const THANKS =
  "Thank you to the whole community for all the feedback and support. You shaped this game into what it is today.";
// data: the vote totals. content: the game content. Both are set when the page is written.
let data = null,
  content = null;
// The poll called the 1v1 mode just "Draft Duels".
const word = (name) => t(name === "Draft Duels" ? "Draft Duels (1v1)" : name);

// Favourite and least favourite votes of one list, side by side.
function diverging(favKey, leastKey, all = false) {
  const f = data.questions[favKey],
    l = data.questions[leastKey],
    fm = new Map(f.counts),
    lm = new Map(l.counts);
  const names = [...new Set([...fm.keys(), ...lm.keys()])];
  const rows = names
    .map((n) => ({ n, f: fm.get(n) || 0, l: lm.get(n) || 0 }))
    .sort((a, b) => b.f - b.l - (a.f - a.l) || b.f - a.f);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.f, r.l))),
    limit = 8,
    shown =
      all || rows.length <= limit * 2
        ? rows
        : [...rows.slice(0, limit), ...rows.slice(-limit)];
  const row = (r) =>
    `<div class="svr-row"><div class="svr-who">${answerPicture(favKey, r.n, "svr-face")}<span>${esc(word(r.n))}</span></div><div class="svr-half l" title="${percent(r.l, l.answered)}%">${r.l ? `<span class="svr-n">${r.l}</span>` : ""}<i style="width:${(r.l / max) * 85}%"></i></div><div class="svr-half r" title="${percent(r.f, f.answered)}%"><i style="width:${(r.f / max) * 85}%"></i>${r.f ? `<span class="svr-n">${r.f}</span>` : ""}</div><div class="svr-net">${r.f - r.l > 0 ? "+" : ""}${r.f - r.l}</div></div>`;
  return `<div class="svr-legend"><span><i class="svr-key least"></i><span>Least favourite</span> (${num(l.answered)})</span><span><i class="svr-key fav"></i><span>Favourite</span> (${num(f.answered)})</span></div><div class="svr-dv">${shown.map(row).join("")}</div>${rows.length > limit * 2 ? `<button class="dive-plain" data-rows="${all ? "few" : "all"}" data-pair="${favKey}">${all ? esc("Show top and bottom only") : esc(t(`Show all ${rows.length}`))}</button>` : ""}`;
}
// Translations are stored under the text on one line, so effects with several lines are looked up that way.
function effectText(text) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  const translated = t(oneLine);
  return translated === oneLine ? text : translated;
}
// Marks a tile so that hovering or tapping it opens the window with its name, votes and effect.
const about = (name, key) =>
  `tabindex="0" data-about="${esc(`${key}|${name}`)}"`;
function aboutHTML(id) {
  const key = id.slice(0, id.indexOf("|")),
    name = id.slice(key.length + 1);
  const counts = data.questions[key].counts,
    place = counts.findIndex(([answer]) => answer === name);
  const effect = effectText(answerEffect(content, key, name));
  return `<b dir="auto">${esc(word(name))}</b><small>${place + 1}. · ${esc(voteCount(counts[place][1]))}</small>${effect ? `<p dir="auto">${esc(effect)}</p>` : ""}`;
}
// The podium and the icons under it show this many answers.
const GRID_LAST = 27;
function podium(key, title) {
  const q = data.questions[key],
    top = q.counts.slice(0, GRID_LAST),
    [a, b, c] = top;
  const step = (x, cls, place) =>
    x
      ? `<div class="svr-step ${cls}" ${about(x[0], key)}>${answerPicture(key, x[0])}<span class="svr-nm">${esc(word(x[0]))}</span><div class="svr-plinth">${place} · ${esc(voteCount(x[1]))}</div></div>`
      : "<div></div>";
  return `<div class="svr-card"><h3>${esc(title)}</h3><p class="svr-sub">${esc(t(`${num(q.answered)} answers`))}</p><div class="svr-podium">${step(b, "second", 2)}${step(a, "first", 1)}${step(c, "third", 3)}</div>${
    top.length > 3
      ? `<div class="svr-icons">${top
          .slice(3)
          .map(
            ([n, v], i) =>
              `<div class="svr-icon" ${about(n, key)} aria-label="${esc(`${i + 4}. ${word(n)}, ${voteCount(v)}`)}">${answerPicture(key, n)}<b>${num(v)}</b></div>`,
          )
          .join("")}</div>`
      : ""
  }</div>`;
}
// The page's markup. depth: the metres of the player's Deep Dive, or null without one. votes, gameContent: the totals
// (survey-150k-data.js) and the game content, kept for the details window.
export function resultsMarkup(votes, gameContent, depth) {
  data = votes;
  content = gameContent;
  const q = data.questions,
    modes = q.fav_online_mode,
    colors = [
      "var(--svr-s1)",
      "var(--svr-s2)",
      "var(--svr-s3)",
      "var(--svr-s4)",
    ];
  const places = data.places,
    placeMax = places.top[0]?.[1] || 1;
  return `<div class="svr"><header class="svr-head"><div><h2>150K player Christmas poll results</h2><p class="svr-sub">${esc(t(`${num(data.players)} players answered. Thank you!`))}</p></div>${depth === null ? "" : `<p class="svr-mine"><span>Deep Dive</span> <b>${num(depth)} m</b></p>`}</header>
<section class="svr-thanks"><p>${esc(THANKS)}</p><a class="svr-discord" href="${DISCORD}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4a19.8 19.8 0 0 0-4.9-1.5l-.6 1.2a18.3 18.3 0 0 0-5.6 0l-.6-1.2a20 20 0 0 0-4.9 1.5C.6 9 .1 13.5.4 18a20 20 0 0 0 6 3l1.2-2a12 12 0 0 1-1.9-.9l.5-.4c3.8 1.8 7.9 1.8 11.6 0l.5.4-1.9.9 1.2 2a20 20 0 0 0 6-3c.4-5.2-.7-9.6-3.3-13.6ZM8.3 15.4c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Zm7.4 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Z"/></svg><span>Join the Discord</span></a></section>
<section class="svr-tiles"><div class="svr-tile"><b>${num(data.players)}</b><span>players answered</span></div><div class="svr-tile"><b>${num(places.count)}</b><span>places represented</span></div><div class="svr-tile"><b class="word">${esc(word(q.fav_character.counts[0]?.[0] || "—"))}</b><span>most loved character</span></div><div class="svr-tile"><b class="word">${esc(word(modes.counts[0]?.[0] || "—"))}</b><span>favourite online mode</span></div></section>
<section class="svr-card"><h3>Characters: loved vs. disliked</h3><p class="svr-sub">Favourite picks grow right, least favourite picks grow left.</p><div data-pair-box="fav_character">${diverging("fav_character", "least_character")}</div></section>
<section class="svr-card"><h3>Opponents: loved vs. disliked</h3><p class="svr-sub">Who players enjoy facing, and who they dread.</p><div data-pair-box="fav_opponent">${diverging("fav_opponent", "least_opponent")}</div></section>
<h3 class="svr-section">Favourite relics</h3><section class="svr-grid3">${podium("fav_relic", "Favourite normal relic")}${podium("fav_shadow_relic", "Favourite shadow relic")}${podium("fav_fused_relic", "Favourite fused relic")}</section>
<h3 class="svr-section">New in this poll</h3><section class="svr-grid2 pairs">${podium("fav_pack", "Favourite booster pack")}${podium("fav_curse", "Favourite curse")}${podium("fav_loadout", "Favourite loadout")}${podium("fav_sleeve", "Favourite card sleeve")}</section>
<section class="svr-card"><h3>Favourite online mode</h3><p class="svr-sub">${esc(t(`${num(modes.answered)} answers`))}</p><div class="svr-stack">${modes.counts.map(([n, v], i) => `<div style="flex:${v};background:${colors[i % 4]}">${percent(v, modes.answered)}%</div>`).join("")}</div><div class="svr-modes">${modes.counts.map(([n, v], i) => `<div class="svr-mode">${answerPicture("fav_online_mode", n)}<div><b style="color:${colors[i % 4]}">${percent(v, modes.answered)}%</b><span>${esc(word(n))}</span></div></div>`).join("")}</div></section>
<section class="svr-card"><h3>Where players are from</h3><p class="svr-sub">${esc(t(`${num(places.answered)} players told us`))}</p><div class="svr-places"><div class="svr-map-box"><div class="svr-map" data-no-i18n aria-label="${esc(t("World map of where players are from"))}"></div><div class="svr-map-tip" data-no-i18n role="status" hidden></div><div class="svr-zoom"><button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button><button type="button" data-zoom="reset" aria-label="Reset zoom" title="Reset zoom">⟲</button></div><div class="svr-legend svr-map-legend"><i class="svr-swatch"></i><span>No players</span><i class="svr-ramp" style="background:${RAMP_CSS}"></i><span>25%+</span><span class="svr-map-hint">Hover or tap a country. Scroll or pinch to zoom.</span></div></div><div class="svr-place-list" data-no-i18n>${places.top
    .slice(0, 12)
    .map(
      ([code, v]) =>
        `<div class="svr-hbar" data-c="${code}"><span class="svr-t">${esc(countryName(code, currentLanguage()))}</span><span class="svr-track"><i style="width:${(v / placeMax) * 100}%"></i><em>${percent(v, places.answered)}%</em></span></div>`,
    )
    .join("")}</div></div></section>
<div class="dive-row">${depth === null ? "" : '<button class="dive-go" data-dive="cards">Back to my cards</button>'}</div></div>`;
}

// ---- The details window: it follows the mouse, and a tap or the keyboard's focus everywhere else ----
const ABOUT_GAP = 8;
function showAbout(box, tile) {
  box.hidden = !tile;
  if (!tile) return;
  box.innerHTML = aboutHTML(tile.dataset.about);
  const at = tile.getBoundingClientRect(),
    size = box.getBoundingClientRect(),
    above = at.top - size.height - ABOUT_GAP;
  const top =
    above >= ABOUT_GAP
      ? above
      : Math.min(at.bottom + ABOUT_GAP, innerHeight - size.height - ABOUT_GAP);
  const left = at.left + (at.width - size.width) / 2;
  box.style.left = `${Math.max(ABOUT_GAP, Math.min(innerWidth - size.width - ABOUT_GAP, left))}px`;
  box.style.top = `${Math.max(ABOUT_GAP, top)}px`;
}
// Gives the written page its map, its "Show all" buttons and the details window. panel: the scrolling element around
// the page.
export function wireResults(panel) {
  const page = panel.querySelector(".svr");
  const box = Object.assign(document.createElement("div"), {
    className: "svr-about",
    hidden: true,
  });
  box.setAttribute("role", "tooltip");
  page.append(box);
  const tileOf = (event) => event.target.closest?.("[data-about]");
  const onMouse = (show) => (event) =>
    event.pointerType === "mouse" &&
    showAbout(box, show ? tileOf(event) : null);
  page.addEventListener("pointerover", onMouse(true));
  page.addEventListener("pointerleave", onMouse(false));
  page.addEventListener("focusin", (event) => {
    if (event.target.matches(":focus-visible")) showAbout(box, tileOf(event));
  });
  panel.addEventListener("scroll", () => showAbout(box, null), {
    passive: true,
  });
  page.addEventListener("click", (event) => {
    showAbout(box, tileOf(event));
    const button = event.target.closest("[data-pair]");
    if (!button) return;
    const key = button.dataset.pair;
    button.closest("[data-pair-box]").innerHTML = diverging(
      key,
      key.replace("fav_", "least_"),
      button.dataset.rows === "all",
    );
  });
  void drawMap(page, data.places);
}
