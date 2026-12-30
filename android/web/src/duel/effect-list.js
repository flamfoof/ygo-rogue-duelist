// The "In Effect" list at the side of a duel: every card of the open chain, newest first, who activated it, what it
// targets and which one is resolving. The chain panel (mobile.js playChainCue) flashes each step; this list stays.
// Rows are {link, code, player, state, targets}; code 0 means a card the viewers may not be told about.
import { L } from "../engine/engine.js";

const FACE_UP = 5; // POS_FACEUP (face-up Attack | Defense)

// A target's code when everyone at the table can see it, else 0: face-up on the field or banished, or in a Graveyard.
export function publicCardCode(engine, card) {
  const { controller, location, sequence } = card;
  if (![L.MZONE, L.SZONE, L.GRAVE, L.REMOVED].includes(location)) return 0;
  if (engine.maskedMonsters?.isMasked(card, L)) return 0;
  const found = engine.query(controller, location)?.[sequence];
  if (!found?.code) return 0;
  return location === L.GRAVE || found.position & FACE_UP ? found.code : 0;
}

function linkState(link, resolvingLink) {
  if (link.negated) return "negated";
  if (link.inactive) return "resolved";
  return link === resolvingLink ? "resolving" : "activated";
}

// The open chain as the engine knows it now. Links resolve newest first, so the newest open one is the one resolving.
export function effectRows(engine) {
  const chain = [...(engine.activeChain || [])].reverse();
  const resolvingLink = chain.find(
    (link) => !link.inactive && link.code === engine.resolvingChain,
  );
  return chain.map((link) => ({
    link: link.link,
    code: link.code,
    player: link.player,
    state: linkState(link, resolvingLink),
    targets: (link.targets || []).map((target) => target.publicCode || 0),
  }));
}

// The rows after one chain cue, so that during the animations the list shows only what the player has seen.
// current: effectRows of the engine, which has the targets the cue does not carry.
export function cueRows(rows, cue, current = []) {
  if (cue.stage === "activate") {
    const known = current.find(
      (row) => row.link === cue.link && row.code === cue.code,
    );
    const row = {
      link: cue.link,
      code: cue.code,
      player: cue.card?.controller === 1 ? 1 : 0,
      state: "activated",
      targets: known?.targets || [],
    };
    return [row, ...(cue.link === 1 ? [] : rows)];
  }
  const state = cue.stage === "negated" ? "negated" : "resolving";
  return rows.map((row) => {
    if (row.link === cue.link) return { ...row, state };
    return row.state === "resolving" ? { ...row, state: "resolved" } : row;
  });
}

const STATE_WORDS = {
  resolving: "In Effect",
  negated: "Negated",
  activated: "Activated",
  resolved: "",
};

// cardName and escape come from the screen; players are the two names as the life bar shows them.
export function effectListMarkup(rows, { cardName, escape, players }) {
  const name = (code) => escape(code ? cardName(code) : "Face-down card");
  const entry = (row) => {
    const targets = row.targets.length
      ? `<small class="effect-targets"><span>Targets</span> ${row.targets.map((code) => `<span>${name(code)}</span>`).join(", ")}</small>`
      : "";
    return (
      `<li class="effect-${row.state}${row.player ? " enemy" : ""}">` +
      `<button type="button" data-inspect="${row.code}" data-preview="${row.code}">${name(row.code)}</button>` +
      `<em>${STATE_WORDS[row.state]}</em>` +
      `<small class="effect-owner">${escape(players[row.player] || "")}</small>` +
      `${targets}</li>`
    );
  };
  return rows.map(entry).join("");
}

// Draws the list into the duel's field, or takes it away when no chain is open.
export function showEffectList(field, rows, helpers) {
  let list = field?.querySelector(":scope > .effect-list");
  if (!field || !rows.length) return list?.remove();
  if (!list) {
    list = document.createElement("ol");
    list.className = "effect-list";
    list.setAttribute("aria-live", "polite");
    field.append(list);
  }
  list.dataset.count = rows.length;
  const markup = effectListMarkup(rows, helpers);
  if (list.dataset.markup !== markup) {
    list.dataset.markup = markup;
    list.innerHTML = markup;
  }
}
