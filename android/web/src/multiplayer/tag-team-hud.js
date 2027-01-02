// What a three- or four-player Tag duel adds to the screen, at the top of the card text column: the fight on now and the next one
// (tag-duel.js tagFights), and who is missing, with the choice to let the CPU play for them (tag-crew.js).
import { t } from "../core/i18n.js";
import { tagFights } from "../engine/tag-duel.js";
import { fill, place } from "../onslaught/onslaught-hud.js";
import { esc } from "../survey/survey-common.js";
import { playerTag } from "./tag-team-ui.js";

const TURNS_ID = "team-turns";
const NOTES_ID = "team-notes";
const BODY_CLASS = "team-duel";

export function removeTeamHud() {
  document.getElementById(TURNS_ID)?.remove();
  document.getElementById(NOTES_ID)?.remove();
  document.body.classList.remove(BODY_CLASS);
}

function duelistTag(ui, tag, { side, seat }) {
  return side === 0
    ? playerTag(ui.content, ui.view.characters, seat, ui.view.seat)
    : `<span class="team-player ai">${esc(tag.names[1][seat])}</span>`;
}

function turnsMarkup(ui, board) {
  const { tag } = board,
    line = (fight) =>
      fight.map((duelist) => duelistTag(ui, tag, duelist)).join(" vs "),
    { current, next } = tagFights({
      activeSeats: tag.activeSeats,
      teamSize: ui.view.characters.length,
      turnPlayer: board.player,
    });
  return `<p><span>Current:</span> ${line(current)}</p><p class="next"><span>Next:</span> ${line(next)}</p>`;
}

// Translated as one sentence, then the player's colored name goes where the language wants it.
const cpuPlaysFor = (player) =>
  t("The CPU plays for {0}.").replace("{0}", player);

// With four players more than one teammate may still have to agree.
const waitingForVotes = (players) =>
  players > 3
    ? "Waiting for the other players to agree."
    : "Waiting for the other player to agree.";

function notesMarkup(ui) {
  const { characters, seat: own } = ui.view,
    { asking, votes, cpu } = ui.session.crew.shared,
    name = (seat) => playerTag(ui.content, characters, seat);
  return [
    ...asking.map((seat) => {
      const agreed = votes[seat]?.includes(own);
      return `<div class="team-absent" role="group"><p>${name(seat)} has been away for a while.</p>${agreed ? `<p>${waitingForVotes(characters.length)}</p>` : `<button type="button" data-cpu-vote="${seat}">Let the CPU play for them</button>`}</div>`;
    }),
    ...cpu.map((seat) =>
      seat === own
        ? "<p>The CPU plays for you until your next turn.</p>"
        : `<p>${cpuPlaysFor(name(seat))}</p>`,
    ),
  ].join("");
}

// One of the two boxes, created on first use.
function box(ui, id) {
  let element = document.getElementById(id);
  if (element) return element;
  element = document.createElement("aside");
  element.id = id;
  element.addEventListener("click", (event) => {
    const vote = event.target.closest("[data-cpu-vote]");
    if (vote) ui.session?.crew?.vote(+vote.dataset.cpuVote);
  });
  document.body.append(element);
  return element;
}

// Draws the boxes for the duel step on screen; `board` is its snapshot.
export function drawTeamHud(ui, board) {
  if (
    !ui?.session?.crew ||
    !ui.alive ||
    ui.view?.phase !== "duel" ||
    !board?.tag?.activeSeats ||
    !document.querySelector(".duel")
  )
    return removeTeamHud();
  document.body.classList.add(BODY_CLASS);
  const turns = box(ui, TURNS_ID),
    notes = box(ui, NOTES_ID);
  fill(turns, turnsMarkup(ui, board));
  fill(notes, notesMarkup(ui));
  place(turns, notes);
}
