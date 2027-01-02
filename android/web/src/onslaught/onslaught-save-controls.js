// The buttons for saving a three-player match and for giving an empty seat away, on every screen of the match and in the
// duel's card column (onslaught-lobby.js, onslaught-hud.js). Their actions are handled in onslaught-save.js.
import { esc } from "../survey/survey-common.js";
import { emptySeats, SAVABLE_PHASES } from "./onslaught-save-rules.js";

const nameOf = (room, seat) => esc(room.players[seat]?.name || "that player");

export function saveButton(room) {
  if (room.viewer === undefined) return "";
  if (!SAVABLE_PHASES.includes(room.phase) || !(room.game > 0)) return "";
  const votes = room.saveVotes || [],
    mine = votes.includes(room.viewer),
    others = votes.length - (mine ? 1 : 0);
  return `<p class="onslaught-away" role="status"><button type="button" data-collector="save-match" aria-pressed="${mine}">${mine ? "Waiting to save…" : "Save and close"}</button>${others ? ` ${others} other ${others === 1 ? "player wants" : "players want"} to save.` : ""}</p>`;
}

// A new player asking for an empty seat: one button for each seat this player may vote to give them.
export function seatRequest(room) {
  if (room.viewer === undefined) return "";
  const { claim } = room,
    seats = claim ? emptySeats(room).filter((s) => s !== room.viewer) : [];
  if (!seats.length) return "";
  const voted = claim.votes[room.viewer];
  const give = seats
    .map(
      (seat) =>
        `<button type="button" data-collector="seat-vote" data-seat="${seat}" ${voted === seat ? "disabled" : ""}>Give them ${nameOf(room, seat)}’s seat</button>`,
    )
    .join(" ");
  return `<div class="onslaught-absent" role="group"><p>${esc(claim.name)} joined with the room code and asks for an empty seat. All the others have to agree.</p>${give} <button type="button" data-collector="seat-refuse">Refuse</button></div>`;
}

// Both are nothing for spectators, or before this player's seat is known.
export const saveControlsMarkup = (room) =>
  seatRequest(room) + saveButton(room);
