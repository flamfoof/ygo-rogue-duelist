// Pausing and saving a three-player match on this device: the list of saved matches with Continue, the screen that waits
// until all three are back, and asking for an empty seat. draft-ui.js (DraftUI, `ui` here) calls in; the rooms Worker
// side is multiplayer/cloudflare/onslaught-save.mjs.
import { validDraftSeat } from "../draft/draft-rejoin.js";
import { esc } from "../survey/survey-common.js";
import { SAVE_KEEP_MS } from "./onslaught-save-rules.js";
import { saveControlsMarkup } from "./onslaught-save-controls.js";
import { seatName, threeSeats } from "./onslaught-lobby.js";

// This device's saved matches: [{code, duelist (id and token open the room again), others, points, savedAt, marks: what
// was marked in the shop but not bought yet}].
const SAVED_KEY = "ygo-draft-saved-v1";
const CLAIM_POLL_MS = 3000;
// Screens that show the save buttons or who is back, so they are drawn again when that changes.
const LIVE_SCREENS = ["saved", "waiting", "picking", "shopping"];

function readSaved() {
  let list;
  try {
    list = JSON.parse(localStorage.getItem(SAVED_KEY)) || [];
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.filter(
    (entry) =>
      entry &&
      typeof entry.code === "string" &&
      validDraftSeat(entry.duelist) &&
      Array.isArray(entry.others) &&
      Array.isArray(entry.points) &&
      Number.isFinite(entry.savedAt) &&
      Date.now() - entry.savedAt < SAVE_KEEP_MS,
  );
}

const writeSaved = (list) =>
  localStorage.setItem(SAVED_KEY, JSON.stringify(list));

const forget = (code) =>
  writeSaved(readSaved().filter((entry) => entry.code !== code));

// The shop's marks (onslaught-shop.js ui.shopMarks) hold a Set, which JSON does not keep.
const storedMarks = (marks) =>
  marks && { ...marks, items: [...(marks.items || [])] };
const restoredMarks = (marks) =>
  marks && { ...marks, items: new Set(marks.items) };

function remember(ui, { room, seat }) {
  if (!validDraftSeat(ui.duelist)) return;
  const entry = {
    code: room.code,
    duelist: { id: ui.duelist.id, token: ui.duelist.token },
    others: room.players.filter((_, i) => i !== seat).map((p) => p.name),
    points: room.onslaught.match.points,
    savedAt: room.saved.at,
    marks: storedMarks(ui.shopMarks),
  };
  writeSaved([entry, ...readSaved().filter((e) => e.code !== room.code)]);
}

// What the room's buttons need to know about this player (onslaught-save-controls.js).
export function markViewer(ui, room, seat) {
  if (!room?.onslaught) return;
  room.viewer = seat;
  room.saveVotes =
    ui.hubInfo?.code === room.code ? ui.hubInfo.saveVotes || [] : [];
}

// A presence message from the match hub: who is online and who has voted to save.
export function trackSaveState(ui, message) {
  if (!ui.room?.onslaught || !ui.hubInfo) return;
  if (message.saveVotes) ui.hubInfo.saveVotes = message.saveVotes;
  markViewer(ui, ui.room, ui.seat);
  const state = JSON.stringify([ui.hubInfo.saveVotes, ui.hubInfo.online]);
  if (state === ui.saveState) return;
  ui.saveState = state;
  if (LIVE_SCREENS.includes(ui.mode)) ui.render();
}

function showNotice(ui, text) {
  ui.resetSelection();
  ui.dialog("Draft Onslaught", `<p>${text}</p>`);
}

function watchClaim(ui) {
  clearTimeout(ui.claimTimer);
  ui.claimTimer = setTimeout(
    () =>
      ui.enqueue(async () => {
        if (!ui.alive || !ui.claiming) return;
        try {
          await ui.accept(await ui.api("poll"));
        } catch (error) {
          watchClaim(ui);
          throw error;
        }
      }),
    CLAIM_POLL_MS,
  );
}

// An answer while we ask the two others for a seat: still waiting, or refused.
function acceptClaim(ui, result) {
  if (result.claim) {
    ui.claiming = result.claim.code;
    ui.resuming = result.claim.code;
    ui.mode = "claim";
    ui.render();
    watchClaim(ui);
    return;
  }
  ui.claiming = null;
  showNotice(ui, "The players did not give you a seat.");
}

// The saved match, waiting for all three.
async function showSavedRoom(ui, result) {
  ui.hydrate(result);
  ui.serverOffset = result.now - Date.now();
  await ui.sync(result);
  ui.room = result.room;
  ui.seat = result.seat;
  ui.session.connected = true;
  ui.session.code = result.room.code;
  ui.status = "";
  remember(ui, result);
  clearInterval(ui.countdown);
  document.getElementById("collector-reconnect-timer")?.remove();
  ui.connectHub();
  ui.mode = "saved";
  ui.view = { phase: "waiting" };
  ui.onView(ui.view);
  ui.render();
}

// Handles a Worker answer about saving. True when DraftUI.accept has nothing more to do.
export async function acceptSave(ui, result) {
  // An answer with a room of ours means the seat is ours.
  if (result.record?.room) ui.claiming = null;
  else if (result.claim || ui.claiming) {
    acceptClaim(ui, result);
    return true;
  }
  const { room } = result;
  if (room?.phase === "saved") {
    // Continue was chosen here: wait for the others. Otherwise the match was just closed.
    if (ui.resuming === room.code) await showSavedRoom(ui, result);
    else {
      await ui.sync(result);
      remember(ui, result);
      showNotice(
        ui,
        "The match is saved. All three can continue it from Saved matches.",
      );
    }
    return true;
  }
  if (!ui.resuming) return false;
  const code = ui.resuming;
  ui.resuming = null;
  forget(code);
  if (room && result.record?.room) return false;
  showNotice(
    ui,
    "This saved match is gone, or your seat was given to someone else.",
  );
  return true;
}

// The button on the character select, when this device has saved matches.
export function addSavedButton(ui) {
  const count = readSaved().length;
  if (!count) return;
  ui.root
    .querySelector(".draft-connect-actions")
    ?.insertAdjacentHTML(
      "beforeend",
      `<button class="start-run" data-collector="saved-list">Saved matches (${count})</button>`,
    );
}

function showSavedList(ui) {
  document.querySelector("dialog[open]")?.close();
  const rows = readSaved().map((entry) => {
    const code = esc(entry.code);
    return `<p>Room <b>${code}</b> with ${entry.others.map(esc).join(" and ")} · points ${entry.points.join(" / ")} · saved ${new Date(entry.savedAt).toLocaleDateString()}<br><button type="button" data-collector="saved-continue" data-code="${code}">Continue</button> <button type="button" data-collector="saved-remove" data-code="${code}">Remove</button></p>`;
  });
  ui.dialog(
    "Saved matches",
    (rows.join("") || "<p>No saved matches.</p>") +
      "<p>Removing only forgets the match on this device. The two others can then give your seat to someone who joins with the room code.</p>",
  );
}

async function continueMatch(ui, code) {
  document.querySelector("dialog[open]")?.close();
  const entry = readSaved().find((e) => e.code === code);
  if (!entry) return;
  ui.resetSelection();
  ui.duelist = entry.duelist;
  ui.save();
  ui.shopMarks = restoredMarks(entry.marks);
  ui.resuming = code;
  try {
    await ui.accept(await ui.api("resume"));
    ui.schedule();
  } catch (error) {
    if (error.status !== 400) throw error;
    forget(code);
    ui.resuming = null;
    showNotice(ui, "This saved match is gone.");
  }
}

// Leaves a waiting screen. A saved match stays in the list.
function closeWaiting(ui) {
  clearTimeout(ui.claimTimer);
  ui.claiming = null;
  ui.resuming = null;
  ui.resetSelection();
}

async function voteSeat(ui, body) {
  await ui.accept(await ui.api("seat-vote", body));
}

const ACTIONS = {
  "saved-list": showSavedList,
  "saved-continue": (ui, el) => continueMatch(ui, el.dataset.code),
  "saved-remove": (ui, el) => {
    forget(el.dataset.code);
    ui.render();
    showSavedList(ui);
  },
  "saved-close": closeWaiting,
  "save-match": (ui) => {
    const agree = !ui.room?.saveVotes?.includes(ui.seat);
    ui.hubSend({ t: "save", agree });
  },
  "seat-vote": (ui, el) =>
    voteSeat(ui, { seat: +el.dataset.seat, agree: true }),
  "seat-refuse": (ui) => voteSeat(ui, { agree: false }),
};

// Runs a button of this file. False when the action is not one of them.
export async function saveAction(ui, action, el) {
  const leaving = ["back", "exit"].includes(action);
  if (leaving && ["saved", "claim"].includes(ui.mode)) closeWaiting(ui);
  else if (ACTIONS[action]) await ACTIONS[action](ui, el);
  else return false;
  return true;
}

function savedRoomMarkup(ui) {
  const { room } = ui,
    { back, versions } = room.saved,
    here = (seat) => back[seat] && room.seen?.[seat] === Infinity,
    { points } = room.onslaught.match,
    mixed = new Set(versions.filter(Boolean)).size > 1;
  const seats = threeSeats(
    room,
    ui.content,
    (seat) => `<small>${here(seat) ? "Back" : "Not back yet"}</small>`,
    (seat) => `${points[seat]} points`,
  );
  const missing = [0, 1, 2].filter((seat) => !here(seat));
  const waiting = missing
    .map((seat) => esc(seatName(room, seat)))
    .join(" and ");
  return `<section class="tag-room collector-room"><div class="tag-room-heading"><div><small>ROOM CODE</small><strong>${esc(room.code)}</strong></div><h2>Saved match</h2></div>${seats}<p role="status">${waiting ? `The match goes on once ${waiting} ${missing.length > 1 ? "are" : "is"} back.` : "Starting…"}</p>${mixed ? '<p class="onslaught-away">Everyone needs the same game version: update or refresh the game, then press Continue again.</p>' : ""}${saveControlsMarkup(room)}<div class="draft-room-actions"><button type="button" data-collector="saved-close">Back to menu</button></div></section>`;
}

// Draws the two screens of this file. False for every other mode.
export function renderSaveScreen(ui) {
  if (ui.mode === "saved") ui.page(savedRoomMarkup(ui));
  else if (ui.mode === "claim")
    ui.page(
      `<section class="tag-room collector-room"><h2>Asking for a seat</h2><p role="status">Waiting for the players in room ${esc(ui.claiming)} to agree…</p><div class="draft-room-actions"><button type="button" data-collector="saved-close">Cancel</button></div></section>`,
    );
  else return false;
  return true;
}
