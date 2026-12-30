// What a three-player Tag room shows where tag-ui.js draws a pair: player colors and numbers, the lobby seats, who picked
// what, who pressed which shop button, and how the coins are split. Pure markup from the room view; tag-ui.js asks
// isTrio(view) first, so two-player screens stay as they are. Colors are in styles/mobile/_54-tag-trio.scss.
import { esc } from "../survey/survey-common.js";

export const TRIO_SEATS = [0, 1, 2];
// How the shop's lock-in buttons read in a sentence.
const PRESSED = { buy: "Buy", reroll: "Reroll", next: "Next duel" };

export const isTrio = (view) => view?.characters?.length === TRIO_SEATS.length;
// The other players' seats: one in two-player Tag, two in a team of three.
export const teammates = (view) =>
  (isTrio(view) ? TRIO_SEATS : [0, 1]).filter((seat) => seat !== view.seat);

const joinNames = (names) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// A player's character name, with the number when a teammate plays the same character.
export function playerName(content, characters, seat) {
  const name = content.characters[characters[seat]]?.name || "";
  const twin = characters.some(
    (id, other) => other !== seat && id === characters[seat],
  );
  return twin || !name ? `${name} P${seat + 1}`.trim() : name;
}
// The name in the player's color; your own is marked.
export const playerTag = (content, characters, seat, ownSeat) =>
  `<span class="team-player p${seat + 1}">${esc(playerName(content, characters, seat))}${seat === ownSeat ? " <b>You</b>" : ""}</span>`;
// The number badge, "P2" or your own "P2 · You"; the name shows on hover or tap.
export const seatBadge = (content, view, seat, className = "") =>
  `<button type="button" class="team-badge p${seat + 1} ${className}" data-tag="player-name" data-name="${esc(playerName(content, view.characters, seat))}" title="${esc(playerName(content, view.characters, seat))}">P${seat + 1}${seat === view.seat ? " · <span>You</span>" : ""}</button>`;

// The lobby's three seats. `crew` is TagCrew.shared; `resuming` the saved run being continued, if any.
export function trioLobby({ content, crew, seat, character, resuming }) {
  const characters = TRIO_SEATS.map(
    (i) => crew.characters[i] ?? (i === seat ? character : null),
  );
  const seats = TRIO_SEATS.map((i) => {
    const here = i === seat || crew.online.includes(i),
      duelist = here && content.characters[characters[i]],
      saved = content.characters[resuming?.characters?.[i]];
    if (!duelist)
      return `<div class="tag-player-portrait tag-empty team-seat p${i + 1}"><small>P${i + 1}</small><span>${saved ? `Waiting for the player of ${esc(saved.name)}…` : `Waiting for player ${i + 1}…`}</span></div>`;
    const shown = saved || duelist;
    return `<div class="tag-player-portrait team-seat p${i + 1}"><img src="assets/${esc(shown.sprite)}" alt="${esc(shown.name)}"><strong>${esc(shown.name)}</strong><small>P${i + 1}${i === seat ? " · You" : i === 0 ? " · Host" : ""}</small></div>`;
  });
  return {
    count: TRIO_SEATS.filter((i) => i === seat || crew.online.includes(i))
      .length,
    seats: `<div class="tag-room-players team-seats">${seats.join("")}</div>`,
  };
}

// The line over the opponents of a team of three: who is still choosing.
export function trioPickLine(content, view, boss) {
  const waiting = TRIO_SEATS.filter((seat) => !view.ready[seat]);
  if (!waiting.length) return "All players are locked in";
  if (view.ready[view.seat])
    return `Locked in · waiting for ${esc(joinNames(waiting.map((seat) => playerName(content, view.characters, seat))))}`;
  return boss
    ? "All three bosses are on every screen · each player locks in one"
    : "Choose your next opponent · each player locks in a different one";
}

// How the shared coins are spent: each player's part in their color, then the total.
export function coinSplit(view, costs) {
  const total = costs.reduce((sum, cost) => sum + cost, 0);
  return `<p class="team-split">${costs.map((cost, seat) => `<span class="team-player p${seat + 1}">P${seat + 1} ${cost}</span>`).join("")}<b class="${total > view.run.gold ? "over" : ""}">${total} / ${view.run.gold}</b></p>`;
}
// Who has pressed a shop button, as three small numbers under it; the CPU's seats count as agreed.
export const lockPips = (view, intent) =>
  `<small class="team-pips" aria-hidden="true">${TRIO_SEATS.map((seat) => `<i class="p${seat + 1} ${view.shopping.locks[seat] === intent || view.cpu?.includes(seat) ? "on" : ""}">${seat + 1}</i>`).join("")}</small>`;

// The shop header's line: who the team waits for, or what a teammate wants. {long, short, yours}.
export function trioShopLine(content, view) {
  const { locks, choosing } = view.shopping,
    names = (seats) =>
      esc(
        joinNames(
          seats.map((seat) => playerName(content, view.characters, seat)),
        ),
      ),
    others = teammates(view).filter((seat) => !view.cpu?.includes(seat)),
    mine = locks[view.seat];
  if (mine) {
    const missing = others.filter((seat) => locks[seat] !== mine);
    return {
      long: `Waiting for ${names(missing)} to press ${PRESSED[mine]}`,
      short: "Waiting",
    };
  }
  const asking = others.filter((seat) => locks[seat]);
  if (asking.length)
    return {
      long: asking
        .map((seat) => `${names([seat])} pressed ${PRESSED[locks[seat]]}`)
        .join(" · "),
      short: PRESSED[locks[asking[0]]] + " ✓",
      yours: true,
    };
  const busy = others.filter((seat) => choosing?.[seat]);
  if (busy.length)
    return {
      long: `${names(busy)} ${busy.length > 1 ? "are" : "is"} making a relic choice`,
      short: "Choosing",
    };
  return { long: "Shopping together", short: "Together" };
}
