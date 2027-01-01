// The Duel log window: turns the engine's text log into tappable rows. A row whose text names cards shows their
// thumbnails and opens those cards. Imported by mobile.js (the "Duel log" dialog) and tested by test_effect_options.mjs.
// Rows are light blue for what the player did and light red for what the opponent did (user, 2026-12-25, UI idea 39.2).
// Three-player duels name everyone instead, in their player colors, and fold away what the reader has already seen.
// Classes used by mobile.css: duel-log, log-turn, log-action, log-event, log-loss, log-you, log-opponent, log-p1 to
// log-p3, log-thumbs, log-text, log-filters, log-fold, log-life, log-since. The filters and the folding turns are plain
// HTML and CSS (_60-duel-log.scss): a row says what it is about in data-kind.
import { isBattleCause, lineKind, lossPart } from "../engine/log-lines.js";
// Resolve only card names already present in the player-visible log text.
// Never consult hidden engine zones to enrich an entry.
// Per card list: the name->id map and the name regex, built once because logs are re-read on every open.
const indexes = new WeakMap();
const MAX_THUMBS = 3;
const TURN = /^Turn \d+ · /;
// Escapes regex characters so a card name can be matched literally.
const escapePattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const esc = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
// `codes`: the line's own cards when one is randomized (engine.js logCodes); they stand in for the real card of that name.
// Ids of the cards whose names appear in one log line. Names match only as whole words (letters/digits around them
// do not count) and the longest name wins, so "Dark Magician Girl" is not read as "Dark Magician".
export function logCards(text, cards, codes = null) {
  let index = indexes.get(cards);
  if (!index) {
    const names = new Map();
    for (const card of cards)
      if (card.name && !names.has(card.name)) names.set(card.name, card.id);
    index = {
      names,
      nameOf: new Map(cards.map((card) => [card.id, card.name])),
      pattern: new RegExp(
        "(^|[^\\p{L}\\p{N}])(" +
          [...names.keys()]
            .sort((a, b) => b.length - a.length)
            .map(escapePattern)
            .join("|") +
          ")(?=$|[^\\p{L}\\p{N}])",
        "gu",
      ),
    };
    indexes.set(cards, index);
  }
  index.pattern.lastIndex = 0;
  return [
    ...new Set(
      [...String(text).matchAll(index.pattern)].map(
        (match) =>
          (codes || []).find((code) => index.nameOf.get(code) === match[2]) ??
          index.names.get(match[2]),
      ),
    ),
  ];
}
// The player a line starts with, in a three-player duel; `players` = [{ name, number }]. The longest name wins.
const namedPlayer = (text, players) =>
  players
    .toSorted((a, b) => b.name.length - a.name.length)
    .find(({ name }) => text.startsWith(name + " "));
// CSS class for who acted, from how the line starts ("You ...", "Opponent ..." or a player's name).
function side(text, players = []) {
  if (/^Your?\b/.test(text)) return " log-you";
  if (/^Opponent\b/.test(text)) return " log-opponent";
  const player = namedPlayer(text, players);
  return player ? ` log-p${player.number}` : "";
}
// The same for lost LP, where the line starts with who lost them: an attack is the turn player's, an effect belongs to
// whoever activated its card. logs run from new to old, so what happened before line i comes after it. "" when unknown.
function lossSide(logs, i, cause, players) {
  if (!cause) return "";
  const older = logs.slice(i + 1);
  if (isBattleCause(cause)) {
    const turn = older.find((text) => TURN.test(text));
    return side((turn || "").replace(TURN, ""), players);
  }
  return side(
    older.find((text) => /activates? /.test(text) && text.includes(cause)) ||
      "",
    players,
  );
}
// A row about lost LP: how much, then what did it.
function lossRow(logs, i, loss, players) {
  const cause = logs[i].slice(loss.length).replace(/^ · /, "");
  return `<p class="log-event log-loss${lossSide(logs, i, cause, players)}" data-kind="life"><b>${esc(loss)}</b>${cause ? ` <span>${esc(cause)}</span>` : ""}</p>`;
}
// Up to three card pictures for a log row.
const thumbs = (ids, image) =>
  `<span class="log-thumbs">${ids
    .slice(0, MAX_THUMBS)
    .map(
      (id) => `<img src="${image(id)}" alt="" loading="lazy" decoding="async">`,
    )
    .join("")}</span>`;
// One log line as a row: a lost-LP line, a button when it names cards, else plain text.
function logRow(logs, i, { cards, image, codes, players }) {
  const text = logs[i];
  const loss = lossPart(text);
  if (loss) return lossRow(logs, i, loss, players);
  // A nickname may be a card's name, so the player's name is left out of the search.
  const actor = namedPlayer(text, players)?.name || "";
  const ids = logCards(text.slice(actor.length), cards, codes?.[i]);
  const kind = `data-kind="${lineKind(text)}"`;
  return ids.length
    ? `<button class="log-action${side(text, players)}" ${kind} data-do="log-action" data-cards="${ids.join(",")}">${image ? thumbs(ids, image) : ""}<span class="log-text">${esc(text)}</span><small>›</small></button>`
    : `<p class="log-event${side(text, players)}" ${kind}>${esc(text)}</p>`;
}
// Everyone's LP when a turn ended (or now) and how much it changed in that turn, for a three-player duel.
function lifeAfter(turn, { lifePoints, lifePointHistory, logPlayers }) {
  const before = lifePointHistory[turn - 1];
  const after = lifePointHistory[turn] || lifePoints;
  if (!before) return "";
  const each = logPlayers.map(({ name, number }, seat) => {
    const change = after[seat] - before[seat];
    const changed = change ? ` (${change > 0 ? "+" : ""}${change})` : "";
    return `<span class="onslaught-player p${number}">${esc(name)} ${after[seat]}${changed}</span>`;
  });
  return `<span class="log-life">${each.join("")}</span>`;
}
// The rows from line `from` up to line `to`. Each turn folds together under its heading, `open` or not.
// The engine keeps the log newest first and writes "Turn N" when that turn starts, so in the list the turn's line
// comes after its own actions; each heading is moved above them (smoke test 2026-12-25: actions sat under the next
// turn's heading).
function rows(logs, from, to, context, open = true) {
  let html = "",
    turnRows = "";
  for (let i = from; i < to; i++) {
    if (TURN.test(logs[i])) {
      const life = context.table
        ? lifeAfter(parseInt(logs[i].slice("Turn ".length)), context.table)
        : "";
      html += `<details class="log-fold"${open ? " open" : ""}><summary><h4 class="log-turn">${esc(logs[i])}</h4>${life}</summary>${turnRows}</details>`;
      turnRows = "";
    } else turnRows += logRow(logs, i, context);
  }
  return html + turnRows;
}
// One choice of what the log shows: everything, one kind of line, or one player's lines.
const filter = (value, label, className = "") =>
  `<label${className ? ` class="${className}"` : ""}><input type="radio" name="log-filter" value="${value}"${value === "all" ? " checked" : ""}><span>${esc(label)}</span></label>`;
const KIND_FILTERS = [
  ["all", "All"],
  ["effect", "Effects"],
  ["attack", "Attacks"],
  ["life", "Damage and LP"],
  ["summon", "Summons"],
];
const filters = (players) =>
  `<div class="log-filters" role="radiogroup" aria-label="Show">${KIND_FILTERS.map(([value, label]) => filter(value, label)).join("")}${players.map(({ name, number }) => filter(`p${number}`, name, `onslaught-player p${number}`)).join("")}</div>`;
// Where the lines of the reader's last own turn begin (the current one does not count), or the log's end: everything
// before that line happened since.
function seenFrom(logs, reader) {
  const turns = logs.flatMap((text, i) => (TURN.test(text) ? [i] : []));
  const own = turns.findIndex(
    (i, at) =>
      at > 0 && logs[i].replace(TURN, "").startsWith(reader.name + " "),
  );
  return own < 0 ? logs.length : turns[own - 1] + 1;
}
// HTML of the whole log. Lines like "Turn 3 · ..." become headings. `image(id)` gives a card picture URL, or null for
// no thumbnails. `codes[i]`: line i's own cards (engine.js logCodes). Rows with cards are buttons
// (data-do="log-action", data-cards="id,id") handled in mobile.js.
// `table`: a three-player duel's table (onslaught-view.js), for its players' names and who is reading.
export function duelLogMarkup(
  logs,
  cards,
  image = null,
  codes = [],
  table = null,
) {
  const players = table?.logPlayers || [];
  const context = { cards, image, codes, players, table };
  const seen = table ? seenFrom(logs, players[table.seat]) : logs.length;
  const recent = rows(logs, 0, seen, context) || "<p>No actions yet.</p>";
  const body =
    seen < logs.length
      ? `<h3 class="log-since">Since your last turn</h3>${recent}<h3 class="log-since">Earlier in this duel</h3>${rows(logs, seen, logs.length, context, false)}`
      : recent;
  return `<div class="duel-log"><p class="log-help">Tap a highlighted action to read the cards involved.</p>${logs.length ? filters(players) : ""}${body}</div>`;
}
