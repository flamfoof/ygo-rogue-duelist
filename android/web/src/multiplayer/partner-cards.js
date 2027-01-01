// The teammate's cards in the Tag deck editor (CaptDarkMatter on Discord, 2026-12-30): they follow this player's own
// cards under a blue layer, and a tap asks the teammate for that copy. A request is only a wish: the cards still change
// hands on the trade screen, where both players press Send. The host sends the teammate's collection while cards can be
// traded (tag_campaign.trade_view). Used by tag-ui.js.

const escapeAttribute = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;");
const escapeText = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;");

// Two arrows, one each way.
const tradeIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg>';

// This player's run with the teammate's cards added behind their own, for drawing the deck editor: `run.partner_from` is
// the pool index of the first one (deck-stacks.js isPartnerCopy). `requested` holds the asked copies by their index in this
// longer pool; `pending` replaces the host's list while a request is on its way. Null while cards can't be traded.
export function sharedCollection(view, pending = null) {
  const { run, trade } = view,
    partner = trade?.partner;
  if (!partner) return null;
  const first = run.pool.length,
    cardMods = { ...run.card_mods };
  for (const [index, misprint] of Object.entries(partner.card_mods || {}))
    cardMods[first + Number(index)] = misprint;
  const pool = [...run.pool, ...partner.pool];
  return {
    run: {
      ...run,
      pool,
      card_mods: cardMods,
      new_cards_from: pool.length,
      partner_from: first,
    },
    requested: (pending || trade.requested || []).map((index) => first + index),
  };
}

// One of the teammate's cards as a deck editor tile. The trade mark takes the place of the ★ button (card-marks.js); the
// whole tile is the button. Both labels are always there: a stack is only marked as requested later (stackButton), so the
// styles show "Card Requested" on a selected tile and "Partner’s Card" on another one while it is highlighted.
export function partnerCardMarkup({ id, index, name, image, requested }) {
  const action = "Request from teammate";
  return `<button class="cardbtn partner-card ${requested ? "selected" : ""}" data-tag="partner-card" data-index="${index}" data-id="${id}" data-pad-id="partner-${index}" aria-pressed="${requested}"><img src="${escapeAttribute(image)}" draggable="false"><span>${escapeText(name)}</span><i class="card-mark trade-mark" title="${action}" aria-label="${action}">${tradeIcon}</i><span class="partner-label owner"><em>Partner’s Card</em></span><span class="partner-label asked"><em>Card Requested</em></span></button>`;
}

// How a stack of the teammate's copies differs from one of this player's (deck-stacks.js stackButton): its pips count the
// requested copies, and it is one tile with both kinds of copy in every view.
export const PARTNER_STACK = {
  pane: "",
  extra: 'data-tag="partner-card"',
  words: {
    minus: "Request one copy fewer",
    count: (requested, total) => `${requested} of ${total} copies requested`,
  },
};

// The number of this player's cards the teammate asked for, on the Trade button; empty without any.
export const requestCountMarkup = (trade) =>
  trade?.requestedMine?.length
    ? `<span class="trade-request-count" title="Requested" aria-label="Requested">${trade.requestedMine.length}</span>`
    : "";
