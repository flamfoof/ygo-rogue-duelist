// Markup for the screens around the duels of a Rotating 1v1 room (three or four players): the lobby seats, the standing, the screen after a
// match is won and the last screen. draft-ui.js calls these for rooms with room.rotating; the rules are in
// rotating-rules.js.
import { esc } from "../survey/survey-common.js";
import {
  decidedMarkup,
  matchesWonText,
  seatName,
  lobbySeats,
} from "../onslaught/onslaught-lobby.js";
import { DRAW } from "./rotating-rules.js";

// The words that change with the number of players.
const WORDS = {
  3: {
    players: "Three players",
    watchers: "the third watches",
    duels: "both",
    everyone: "all three",
  },
  4: {
    players: "Four players",
    watchers: "the other two watch",
    duels: "all three",
    everyone: "all four",
  },
};

// The rules of a room of `size` players.
export function rotatingRules(size) {
  const { players, watchers, duels } = WORDS[size];
  return `${players}, 1v1 duels in turn while ${watchers}. Win ${duels} of your duels in a cycle to win the match. If nobody does, everyone drafts and a new cycle starts.`;
}

// What takes the match, in the Draft Screen's head.
export const rotatingGoal = (size) =>
  `Win ${WORDS[size].duels} duels of a cycle`;

const winnerText = (room) =>
  `${esc(seatName(room, room.winner))} won ${WORDS[room.size].duels} duels of the cycle.`;

const winsText = (wins) => `${wins} ${wins === 1 ? "win" : "wins"}`;

export function rotatingSeats(room, content, state) {
  const { matchesWon } = room.rotating;
  return lobbySeats(
    room,
    content,
    state,
    (seat) => winsText(room.score[seat]) + matchesWonText(matchesWon[seat]),
  );
}

// Everyone's wins in the latest cycle and their relics (`relicIcons(seat)`), most wins first.
export function rotatingStanding(room, me, relicIcons) {
  const rows = [...room.score.keys()]
    .toSorted((a, b) => room.score[b] - room.score[a])
    .map(
      (seat) =>
        `<li class="onslaught-player p${seat + 1}${seat === me ? " mine" : ""}"><b>${esc(seatName(room, seat))}</b><span>${winsText(room.score[seat])} in cycle ${room.rotating.cycle}</span><span class="draft-relic-set">${relicIcons(seat)}</span></li>`,
    );
  return `<ol class="onslaught-standing">${rows.join("")}</ol>`;
}

export function rotatingDecidedMarkup(room, me, standing, button, connected) {
  return decidedMarkup(room, me, {
    won: room.winner === me,
    standing,
    button,
    connected,
    how: winnerText(room),
    playOn: `If ${WORDS[room.size].everyone} agree, everyone drafts and a new match starts.`,
  });
}

// The last screen: who won, or why the match ended early.
export function rotatingResultMarkup(room, me, button) {
  const won = room.winner === me,
    title =
      room.winner === null ? "Match ended" : won ? "Match won!" : "Match lost",
    how = room.winner === null ? esc(room.reason) : winnerText(room);
  return `<section class="collector-result ${won ? "triumph" : ""}"><h2>${title}</h2><p>${how}</p>${button("New draft", "new-draft")}${button("Return to menu", "exit-now")}</section>`;
}

// What to say as a duel starts: how the last one ended, then who plays now.
export function duelNotice(room, [first, second]) {
  const last = room.games?.at(-1),
    name = (seat) => seatName(room, seat),
    now = `${name(first)} vs ${name(second)}. ${name(first)} goes first.`;
  if (!last || last.cycle !== room.rotating.cycle) return now;
  const result =
    last.winner === DRAW
      ? "The last duel was a draw."
      : `${name(last.pair[last.winner])} won the last duel${last.reason ? ` (${last.reason.toLowerCase()})` : ""}.`;
  return `${result} Now: ${now}`;
}
