// The room side of a Draft Onslaught duel on this device: what DraftUI (draft-ui.js) does differently in such a room.
// It keeps an OnslaughtView in step with the hub's answer log. An answer of ours is applied only when the hub sends it
// back, so a surrender or time-out that reaches the hub first cannot split the clients.
// Wire seat numbers are room seats; the duel's seats are room.onslaught.order.
import { playerLabel } from "../draft/draft-nickname.js";
import { play3DToss } from "../duel/toss-3d.js";
import { loadDuelResources } from "../engine/engine.js";
import { decode } from "../multiplayer/tag-session.js";
import { showAdminText } from "../multiplayer/room-admin.js";
import { OnslaughtView } from "./onslaught-view.js";
import { onslaughtCardList } from "./onslaught-cards.js";
import { showSideRelics } from "./onslaught-side-relics.js";
import { createOnslaughtCore } from "./onslaught-engine-core.js";
import { drawOnslaughtHud } from "./onslaught-hud.js";
import { closeOutEditor } from "./onslaught-out-editor.js";
import { seatName } from "./onslaught-lobby.js";

const DICE_RESULT_MS = 2500;
const NOTICE_SECONDS = 6;
// Pauses before a clock vote is sent again; the last one repeats.
const VOTE_RETRY_MS = [1000, 1500, 2500, 4000, 8000];
// How long an answer may wait for the hub to hand the prompt over before the player is told why.
const HELD_NOTICE_MS = 10000;
// Pause before a surrender that is not in the log yet is sent again.
const SURRENDER_RETRY_MS = 2000;
const OUT_REASONS = {
  time: "ran out of turn time and is out of this game.",
  surrender: "surrendered this game.",
  left: "is away. The game continues without them.",
  missing: "was not there when the duel started and forfeits it.",
};

const duelKey = (room) => room.code + ":" + room.game;
const gameSeat = (room, roomSeat) => room.onslaught.order.indexOf(roomSeat);
const playerName = (ui, room, roomSeat) =>
  roomSeat === ui.seat ? "You" : seatName(room, roomSeat);

// The dice that set the seats: every round of rolls, then who goes first.
export async function rollForSeats(ui, room) {
  const overlay = document.createElement("div");
  overlay.className = "collector-coin-toss onslaught-dice";
  document.body.append(overlay);
  try {
    for (const { seats, rolls } of room.onslaught.dice) {
      await play3DToss(overlay, "dice", rolls, {
        active: () => ui.alive,
        sound: ui.sound || (() => {}),
      });
      if (!ui.alive) return;
      overlay.textContent = seats
        .map((seat, i) => `${playerName(ui, room, seat)}: ${rolls[i]}`)
        .join(" · ");
      await new Promise((resolve) => setTimeout(resolve, DICE_RESULT_MS));
    }
    const { order, forfeit } = room.onslaught;
    overlay.textContent =
      "Turn order: " +
      order
        .filter((s) => s !== forfeit)
        .map((s) => playerName(ui, room, s))
        .join(", ") +
      (forfeit == null
        ? ""
        : `. ${playerName(ui, room, forfeit)}: missing, forfeits this duel.`);
    await new Promise((resolve) => setTimeout(resolve, DICE_RESULT_MS));
  } finally {
    overlay.remove();
  }
}

// The duel's relic scripts and opening-card costs by game seat, built the same way on all clients from the room.
async function relicSetup(ui, room) {
  if (!room.relics?.some((relics) => relics.length))
    return { scripts: [], fewer: [] };
  const { order } = room.onslaught;
  const setup = await ui.python("draft-duel-setup", {
    relics: order.map((seat) => room.relics[seat] || []),
    characters: order.map((seat) => room.players[seat].character),
    decks: order.map((seat) => room.decks[seat]),
    clean: order.map((seat) => room.onslaught.clean?.[seat] || []),
    seed: room.seed,
  });
  return setup;
}

async function createView(ui, room) {
  const [core, resources] = await Promise.all([
    createOnslaughtCore(),
    loadDuelResources(),
  ]);
  const view = new OnslaughtView([
    ...ui.content.cards,
    ...ui.content.tokenCards,
    ...onslaughtCardList(ui.content),
  ]).initOnslaught(core, resources);
  const { order, turnOrder, turnLimit } = room.onslaught;
  const relics = await relicSetup(ui, room);
  view.startOnslaught({
    relicScripts: relics.scripts,
    decks: order.map((seat) => room.decks[seat]),
    names: order.map((seat) => playerLabel(room.players[seat], ui.content)),
    faces: order.map((seat) => room.players[seat].character),
    numbers: order.map((seat) => seat + 1),
    seed: room.seed,
    order: turnOrder,
    turnLimit,
    reader: gameSeat(room, ui.seat),
    startingLP: room.lp || undefined,
    // Relics that cost an opening card do it as the Thin Ranks hex does.
    curses: [
      ...relics.fewer.map((seat) => ({ seat, curse: "short_handed" })),
      ...(room.onslaught.hex?.active ?? []).map(({ target, curse }) => ({
        seat: gameSeat(room, target),
        curse,
      })),
    ],
  });
  return view;
}

// Applies a logged answer. One the engine refuses is refused by all engines alike, so it counts as a step that
// changed nothing and the same player is asked again; otherwise the hub's log would be stuck on it for good.
function applyAnswer(ui, room, event) {
  const view = ui.game;
  try {
    view.respondFor(
      gameSeat(room, event.seat),
      ui.applied,
      decode(structuredClone(event.response)),
    );
  } catch (error) {
    if (!view.duel.waiting?.retry) throw error;
    view.responseNumber++;
    ui.status = error.message;
    // The screen is drawn again, with the question still open.
    ui.shown = -1;
  }
}

// Applies one log entry. False when the duel had to be rebuilt instead.
function applyEvent(ui, room, event) {
  const view = ui.game;
  if (event.eliminate !== undefined) {
    view.leave(gameSeat(room, event.eliminate));
    if (!ui.restoring && ui.applied === ui.duelLog.confirmed - 1)
      showAdminText(
        `${playerName(ui, room, event.eliminate)} ${OUT_REASONS[event.reason] || "left."}`,
        NOTICE_SECONDS,
      );
  } else if (event.admin) view.responseNumber++;
  // `h` is the state the answer was given in, checked before applying it.
  else if (event.h !== undefined && event.h !== view.checksum()) {
    console.warn("Duel state split at step", ui.applied);
    ui.rebuild();
    return false;
  } else applyAnswer(ui, room, event);
  ui.applied++;
  return true;
}

// Tells the hub whose prompt it is now. It moves on only when every player's vote is in, so a vote that got lost is sent
// again, after growing pauses, until the hub agrees.
function sendClockVote(ui, room, key, attempt = 0) {
  const view = ui.game,
    { order } = room.onslaught,
    actor = view.actorSeat === null ? null : order[view.actorSeat],
    turn = view.duel.game.turn,
    board = view.duel.sides.map((seat) => order[seat]),
    hub = ui.hubInfo,
    clockKey = key + ":" + ui.applied;
  if (
    view.finished ||
    hub?.game !== room.game ||
    (hub.actor === actor && hub.turn === turn) ||
    (!attempt && ui.clockSent === clockKey)
  )
    return;
  ui.hubSend({
    t: "clock",
    game: room.game,
    number: ui.applied,
    turn,
    actor,
    board,
  });
  ui.clockSent = clockKey;
  clearTimeout(ui.voteTimer);
  ui.voteTimer = setTimeout(
    () => {
      if (ui.alive && ui.game === view && ui.clockSent === clockKey)
        sendClockVote(ui, room, key, attempt + 1);
    },
    VOTE_RETRY_MS[Math.min(attempt, VOTE_RETRY_MS.length - 1)],
  );
}

// Sends the answer that was given before the hub handed the prompt over, once it has.
function sendHeldAnswer(ui, room, key) {
  const held = ui.heldAnswer;
  if (!held) return;
  if (held.key === key && held.value.number === ui.applied) {
    if (ui.hubInfo?.actor !== ui.seat) return;
    answerOnslaughtDuel(ui, held.value, held.wire);
  }
  dropHeldAnswer(ui);
}

function dropHeldAnswer(ui) {
  clearTimeout(ui.heldAnswer?.notice);
  ui.heldAnswer = null;
}

function holdAnswer(ui, room, value, wire) {
  dropHeldAnswer(ui);
  const key = duelKey(room);
  ui.heldAnswer = {
    key,
    value,
    wire,
    notice: setTimeout(() => {
      if (ui.alive && ui.room?.phase === "duel" && duelKey(ui.room) === key)
        showAdminText(
          "Waiting for the other players’ games to catch up.",
          NOTICE_SECONDS,
        );
    }, HELD_NOTICE_MS),
  };
  sendHeldAnswer(ui, room, key);
}

// Applies what the hub's log holds. False when the duel is being rebuilt or a step failed.
function applyEvents(ui, room) {
  while (ui.applied < room.events.length) {
    try {
      if (!applyEvent(ui, room, room.events[ui.applied])) return false;
    } catch (error) {
      console.warn("Duel step refused:", error.message);
      ui.status = error.message;
      return false;
    }
  }
  if (ui.game.finished) closeOutEditor(ui);
  return true;
}

// Follows the hub at once, also while the screen still animates an earlier step: a prompt changes hands only when every
// player's vote is in, so a vote that waited for the animations kept the next player waiting too.
export function followOnslaughtDuel(ui) {
  const room = ui.room;
  if (!ui.alive || room?.phase !== "duel" || !ui.game) return;
  const key = duelKey(room);
  if (ui.gameKey !== key || !applyEvents(ui, room)) return;
  if (ui.duelLog.confirmed !== ui.applied) return;
  sendClockVote(ui, room, key);
  sendHeldAnswer(ui, room, key);
}

function sendResult(ui, room, key) {
  const { result } = ui.game.duel.game;
  if (!result || ui.resultSent?.includes(key)) return;
  const { order } = room.onslaught;
  const { actions } = ui.game;
  if (
    ui.hubSend({
      t: "result",
      game: room.game,
      n: ui.applied,
      places: result.places.map((group) => group.map((seat) => order[seat])),
      reason: result.reason,
      actions: order.map((_, seat) => actions[order.indexOf(seat)]),
    })
  )
    ui.resultSent = [...(ui.resultSent || []), key];
}

// Brings the duel up to the confirmed log, draws it, and reports the clock and the result.
export async function updateOnslaughtDuel(ui, room) {
  if (!ui.alive || room?.phase !== "duel" || room !== ui.room) return;
  const key = duelKey(room);
  let fresh = false;
  if (ui.gameKey !== key || !ui.game) {
    ui.game?.destroy();
    ui.game = null;
    const view = await createView(ui, room);
    if (!ui.alive || ui.game) return view.destroy();
    ui.game = view;
    ui.gameKey = key;
    ui.applied = 0;
    ui.shown = -1;
    fresh = true;
  }
  if (!applyEvents(ui, room)) return;
  followOnslaughtDuel(ui);
  if (fresh || ui.shown !== ui.applied) {
    // The duel can move on while this step is being shown (followOnslaughtDuel).
    const step = ui.applied;
    const scenes = ui.game.takeScenes(),
      silent = ui.restoring || (fresh && ui.applied);
    for (const { cues, board } of silent ? scenes.slice(-1) : scenes) {
      showSideRelics(ui.view?.run, board.tag.onslaught, room);
      await ui.onDuel(board, silent ? [] : cues);
      if (!ui.alive) return;
      drawOnslaughtHud(ui);
    }
    ui.shown = step;
  }
  if (!ui.alive || ui.gameKey !== key || !ui.game) return;
  drawOnslaughtHud(ui);
  if (ui.duelLog.confirmed !== ui.applied) return;
  sendResult(ui, room, key);
}

// Gives up the current duel. A lost connection drops the message, so it is sent again until the hub's log has it; the
// hub ignores repeats.
export function surrenderOnslaughtDuel(ui, game) {
  clearTimeout(ui.surrenderTimer);
  const { room } = ui;
  if (
    !ui.alive ||
    room?.phase !== "duel" ||
    room.game !== game ||
    ui.game?.finished ||
    ui.isOut(ui.seat)
  )
    return;
  ui.hubSend({ t: "surrender", game });
  ui.surrenderTimer = setTimeout(
    () => surrenderOnslaughtDuel(ui, game),
    SURRENDER_RETRY_MS,
  );
}

// Sends our answer to the pending prompt, or holds it until the hub hands us the prompt. Nothing is applied until the
// hub echoes it. False when there is nothing to answer.
export function answerOnslaughtDuel(ui, value, wire) {
  const room = ui.room,
    log = ui.duelLog,
    number = ui.applied,
    view = ui.game;
  if (
    !view ||
    view.finished ||
    view.actorSeat !== gameSeat(room, ui.seat) ||
    value.number !== number ||
    log.outbox.has(number)
  )
    return false;
  const hub = ui.hubInfo;
  // The clock votes that hand us the prompt are not all in yet: the hub would refuse the answer.
  if (!hub || hub.game !== room.game || hub.actor !== ui.seat) {
    holdAnswer(ui, room, value, wire);
    return true;
  }
  const packet = {
    t: "r",
    game: room.game,
    n: number,
    response: wire(value.response),
    // Whose turn comes next is only known once applied; the clock votes correct this if it is someone else.
    nextActor: ui.seat,
    turn: hub.turn,
    h: view.checksum(),
  };
  log.outbox.set(number, packet);
  ui.hubSend(packet);
  return true;
}
