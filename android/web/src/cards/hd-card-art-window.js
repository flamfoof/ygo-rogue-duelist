// The HD Card Art row in Settings > Display and its window: how much space the download takes and how much is free,
// then its progress, pause, continue and delete (user, 2026-12-31). Only in the Android, Windows and Linux apps.
// The app does the downloading (hd-card-art.js), so the window can be closed meanwhile; while a download runs its state
// is read twice a second with the window open and every few seconds without it, and never otherwise.
// Imported by mobile.js, which passes its window, button and message functions.
import {
  deleteHdCardArt,
  hdCardArtBlocked,
  hdCardArtOffered,
  pauseHdCardArt,
  readHdCardArt,
  startHdCardArt,
} from "./hd-card-art.js";

const OPEN_POLL_MS = 500;
const CLOSED_POLL_MS = 4000;
// The apps keep this much free on top of the pack being unpacked (SPARE_BYTES there).
const SPARE_BYTES = 50_000_000;
const BODY = "data-hd-card-art";
const ROW = "data-hd-card-art-row";

const ERRORS = {
  space: "There is not enough free space. Make room, then press Continue.",
  offline:
    "The connection was lost. Check your internet connection, then press Continue.",
  damaged:
    "A downloaded file was damaged. Press Continue to download it again.",
  refused: "The HD card art cannot be downloaded right now. Try again later.",
  failed: "The pictures could not be saved. Try again later.",
};
const TOO_LITTLE_SPACE = "There is not enough free space for this download.";
const BLOCKED = {
  compatibility:
    "Compatibility Mode is on, so cards keep the normal pictures. Turn it off to use HD card art.",
  memory: "This device has little memory, so cards keep the normal pictures.",
};

let ui = null, // {dialog, btn, size, toast} from mobile.js
  status = null,
  confirming = false, // the window asks whether to delete
  timer = 0;

// mobile.js passes {dialog(title, html), btn(label, action, attributes, class), size(bytes), toast(text)}.
export function setupHdCardArtWindow(given) {
  ui = given;
}

// The Settings row; "" in the browser version.
export const hdCardArtSetting = () =>
  hdCardArtOffered()
    ? `<div class="set-row"><span class="set-text"><b>HD Card Art</b><small>Sharper pictures where a card is shown large. A separate download.</small></span><span ${ROW}>${ui.btn("Download", "hd-card-art-open")}</span></div>`
    : "";

// The row's button says Manage once pictures are on the device.
export async function fillHdCardArtRow() {
  const row = document.querySelector(`[${ROW}]`);
  if (!row) return;
  const { doneBytes, running } = await readHdCardArt().catch(() => ({}));
  if (doneBytes || running)
    row.innerHTML = ui.btn("Manage", "hd-card-art-open");
}

// The desktop apps have a ShadowNative of their own.
const onAndroid = () => !!globalThis.ShadowNative && !globalThis.ShadowDesktop;

const line = (text, cls = "") => `<p class="${cls}">${text}</p>`;
const count = (number) => number.toLocaleString();

// Free space the rest of the download needs: the missing pictures, and one more pack while it is unpacked.
const spaceNeeded = ({ bytes, doneBytes, largestPack }) =>
  bytes - doneBytes + largestPack + SPARE_BYTES;

function progressMarkup({ cards, doneCards, bytes, doneBytes }) {
  const percent = ((100 * doneBytes) / bytes).toFixed(1);
  return `<div class="hd-art-progress"><p><span>${count(doneCards)} of ${count(cards)} cards</span><span translate="no">${ui.size(doneBytes)} / ${ui.size(bytes)}</span></p><div class="mod-work-bar" role="progressbar" aria-label="HD Card Art" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}"><i style="width:${percent}%"></i></div></div>`;
}

function deleteMarkup({ doneBytes }) {
  return `${line("Delete the HD card art? Cards show the normal pictures again.")}${line(`This frees ${ui.size(doneBytes)}.`)}<div class="settings-actions">${ui.btn("Delete", "hd-card-art-delete", "", "danger")}${ui.btn("Cancel", "hd-card-art-keep")}</div>`;
}

// What a download will take, shown before it starts.
function spaceMarkup(now) {
  const missing = now.bytes - now.doneBytes;
  return `<dl class="hd-art-space"><dt>Download size</dt><dd>${ui.size(missing)}</dd><dt>Space it takes on this device</dt><dd>${ui.size(now.bytes)}</dd><dt>Free space</dt><dd>${ui.size(now.free)}</dd></dl>${onAndroid() ? line("Wi-Fi is recommended for a download of this size.", "notice") : ""}`;
}

// The inside of the window for a state of the download (hdCardArtStatus) and why the device keeps small pictures.
export function hdCardArtMarkup(now, blocked = "") {
  const started = now.doneBytes > 0,
    remove = started ? ui.btn("Delete HD Card Art", "hd-card-art-ask") : "",
    actions = (...buttons) =>
      `<div class="settings-actions">${buttons.join("")}</div>`;
  if (blocked)
    return `${line(BLOCKED[blocked], "notice")}${now.running ? actions(ui.btn("Pause", "hd-card-art-pause")) : actions(remove)}`;
  if (now.running)
    return `${progressMarkup(now)}${line("You can close this window and keep playing.", "muted")}${actions(ui.btn("Pause", "hd-card-art-pause"))}`;
  if (now.complete)
    return `${line("HD card art is on this device.")}${progressMarkup(now)}${actions(remove)}`;
  const enough = now.free >= spaceNeeded(now),
    resume = started || !!now.error,
    problem = enough ? ERRORS[now.error] || "" : TOO_LITTLE_SPACE;
  return `${line("Card pictures almost three times as wide and high, for the card window and the panel beside the duel. Lists and the field keep the small ones.")}${line("Anime, RUSH Duel and OCG style cards, randomized cards and cards from mods keep their own pictures.", "muted")}${started ? progressMarkup(now) : ""}${spaceMarkup(now)}${problem ? `<p class="notice" role="alert">${problem}</p>` : ""}${actions(ui.btn(resume ? "Continue" : "Download", "hd-card-art-start", enough ? "" : "disabled"), remove, ui.btn("Cancel", "close"))}`;
}

const body = () => document.querySelector(`dialog[open] [${BODY}]`);

function draw() {
  const box = body();
  if (!box || !status) return;
  const markup = confirming
    ? deleteMarkup(status)
    : hdCardArtMarkup(status, hdCardArtBlocked());
  if (box.lastMarkup === markup) return;
  box.lastMarkup = markup;
  box.innerHTML = markup;
}

// Reads the state again later while a download runs, and says when it ended behind a closed window.
function follow() {
  clearTimeout(timer);
  if (!status?.running) return;
  timer = setTimeout(
    async () => {
      status = await readHdCardArt().catch(() => status);
      draw();
      if (!status.running && !body())
        ui.toast(
          status.complete
            ? "HD card art is ready."
            : ERRORS[status.error] || ERRORS.failed,
        );
      follow();
    },
    body() ? OPEN_POLL_MS : CLOSED_POLL_MS,
  );
}

const REQUESTS = {
  "hd-card-art-start": startHdCardArt,
  "hd-card-art-pause": pauseHdCardArt,
  "hd-card-art-delete": deleteHdCardArt,
};

// Runs a button of the row or the window (every action that starts with hd-card-art-).
export async function hdCardArtAction(action) {
  if (action === "hd-card-art-open")
    ui.dialog("HD Card Art", `<div class="hd-art" ${BODY}></div>`);
  confirming = action === "hd-card-art-ask";
  try {
    status = await (REQUESTS[action] || readHdCardArt)();
  } catch (error) {
    console.warn("HD card art", error?.message || error);
    ui.toast(ERRORS.failed);
  }
  draw();
  follow();
  if (action !== "hd-card-art-open") void fillHdCardArtRow();
}
