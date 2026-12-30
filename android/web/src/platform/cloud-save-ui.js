// HTML for the cloud save screens in Settings and the first-start prompt. Imported by mobile.js. `btn(label, action)` makes a
// button with that data-do action, `esc` escapes text for HTML (both passed in by mobile.js).
// Cloud save screens (2026-10-29): one code to save on your PC, restore by typing it in. The save is encrypted on
// the device with that code (device-backup.js), so the wording promises only what the design guarantees.
import { saveDeckImage } from "../deck/save-deck-image.js";
import { secretCodeMarkup, copyText } from "../core/secret-code.js";

const CODE_IMAGE_WIDTH = 1000; // the code image saved on Android
const CODE_IMAGE_HEIGHT = 420;
const CODE_IMAGE_CENTER = 500; // half of CODE_IMAGE_WIDTH: the text is centred there
const REVOKE_DELAY_MS = 30000; // keeps the text file's URL alive while the download starts
const JUST_NOW_MS = 60000; // a backup this young was made "just now"
const PRIVACY =
  "<p>Cloud save is off unless you turn it on.</p><p>Your save is encrypted on this device with your code before it is uploaded. The server only keeps that encrypted file and when it was last updated: no name, email or account. It cannot read your save or work out your code.</p><p>Only someone with your code can open your save, so keep it private. If you lose it, nobody can recover your cloud save for you, not even the developer.</p><p>A cloud save that has not been updated for a year is deleted. You can delete yours at any time under Reset Progress.</p>";

// Mods on (device-backup.js slots, user 2026-12-12): the backup goes to a separate modded cloud copy on the same code.
const moddedLine = (names, esc) =>
  names
    ? `<p class="muted cloud-modded">${esc("Modded save")}: ${esc(names.join(", "))}</p>`
    : "";
// The box with the last backup and Back up now (user, 2026-12-25, UI ideas 83.2: right before changing phones, without
// waiting for the next duel). status: deviceBackup.status(); step: "" as it stands, "busy", "done" or "failed" (with the
// reason) while and after the button works (cloud-backup-now.js). Drawn again in place, so it is its own function.
export function cloudStatusMarkup(
  { updatedAt, error },
  btn,
  esc,
  { step = "", reason = "" } = {},
) {
  const when = updatedAt ? new Date(updatedAt).toLocaleString() : "";
  let dot = error ? "bad" : updatedAt ? "good" : "",
    title = when ? `Last backup: ${when}` : "No backup yet",
    text = when
      ? "Press Back up now before you change phones."
      : "Your progress is backed up after your next duel while online.";
  if (error) text = "The last upload failed and will be retried.";
  if (step === "busy") {
    title = "Backing up…";
    text = "Keep the game open.";
  } else if (step === "failed") {
    dot = "bad";
    title = "Not backed up";
    text = reason;
  } else if (step === "done") {
    dot = "good";
    title =
      Date.now() - updatedAt < JUST_NOW_MS
        ? "Backed up just now"
        : "Everything is backed up";
    text = `${when} · safe to change phones`;
  }
  return `<div class="cloud-status" data-cloud-status role="status"><span class="cloud-dot ${dot}" aria-hidden="true"></span><span class="set-text"><b>${esc(title)}</b><small>${esc(text)}</small></span>${btn("Back up now", "cloud-backup-now", step === "busy" ? "disabled" : "", "main-action")}</div>`;
}
// The Cloud Save row in Settings: on/off switch, the code, the status box, and the replaced-save restore button.
export function cloudSettingsMarkup(
  { enabled, code, updatedAt, error, replaced, modded },
  btn,
  esc,
) {
  const mods = modded
    ? `<p class="muted cloud-modded">${esc("Mods are on: this save backs up to a separate modded cloud save on the same code. Your normal cloud save is not changed.")}</p>${moddedLine(modded, esc)}`
    : "";
  const on =
    enabled && code
      ? `<p>Cloud save is on. Your code: <span class="secret-code">${secretCodeMarkup(code, { cls: "cloud-code-inline" })}</span></p>${cloudStatusMarkup({ updatedAt, error }, btn, esc)}${mods}<div class="settings-actions">${btn("Copy code", "cloud-copy-code")}${btn("Show my code", "cloud-code-show")}</div><p class="cloud-code-status muted" role="status"></p>`
      : "";
  // The save a "saves are different" choice replaced (2026-12-01) stays on this device until the next such choice, for at
  // most 7 days (device-backup.js pruneReplacedSave, 2026-12-08).
  const kept = replaced
    ? `<p class="muted">${esc(`Replaced save kept on this device: ${new Date(replaced.at).toLocaleString()}`)}</p><div class="settings-actions">${btn("Bring back the replaced save", "cloud-replaced-open")}</div>`
    : "";
  const desc =
    enabled && code
      ? "On: backed up while you play and when you leave the game."
      : "Backs up while you play and when you leave the game; a code restores it on any device.";
  return `<label class="set-row"><span class="set-text"><b>Cloud Save</b><small>${desc}</small></span><input type="checkbox" class="switch" id="cloud-saves-enabled" ${enabled ? "checked" : ""}></label>${on}<div class="settings-actions">${btn("Restore from code", "cloud-restore-open")}</div>${kept}<details><summary>How cloud save works</summary>${PRIVACY}</details>`;
}

// Shows the cloud code. Keeping it somewhere safe is what the window is for, so those two buttons stand out (user,
// 2026-12-25, UI ideas 87.1; the second one saves an image in the Android app). fresh: the code was just made, so Done
// waits until one of them was pressed (data-cloud-done); Close always works.
export function cloudCodeMarkup(code, intro, btn, esc, { fresh = false } = {}) {
  const native = !!globalThis.ShadowNative?.saveDeckImage;
  return `<p>${intro}</p><p class="cloud-code secret-code" aria-label="Your cloud save code">${secretCodeMarkup(code, { tag: "span" })}</p><p><strong>Save this code somewhere on your PC</strong>, like a text file or a note. It is the only way to get your save back: on any device, open Settings, Saved Data, Restore from code and type it in.</p><p class="muted">Nobody else can see your save. It is encrypted with this code before it leaves this device.</p><div class="cloud-code-actions">${btn("Copy code", "cloud-copy-code", "", "main-action")}${btn(native ? "Save as image" : "Save as text file", "cloud-save-code-file", "", "main-action")}</div><div class="cloud-code-end"><p class="cloud-code-status muted" role="status">${fresh ? "You can close this after saving the code." : ""}</p>${btn("Done", "close", fresh ? "data-cloud-done disabled" : "")}</div>`;
}

// Form to type a cloud save code and restore it. `message` is an error or status line.
export function cloudRestoreMarkup(btn, message = "") {
  return `<p>Type your cloud save code to bring your progress to this device.</p><label class="cloud-restore-field">Cloud save code <input id="cloud-restore-code" maxlength="80" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="K7QXM-4TB9R"></label><p class="cloud-restore-status ${message ? "" : "muted"}" role="status">${message}</p><div class="settings-actions">${btn("Find my save", "cloud-restore-find")}</div>`;
}

// The save found for the typed code (or the replaced save kept on this device) beside the one on this device, so nobody
// replaces the better one by mistake (user, 2026-12-25, UI ideas 88.1). device: deviceBackup.deviceSummary, or null.
export function cloudFoundMarkup(found, device, btn, esc) {
  const side = { ...found.summary, savedAt: found.savedAt };
  return `<div class="cloud-sync-sides">${device ? cloudSyncSideMarkup("This device", device, esc) : ""}${cloudSyncSideMarkup(found.replaced ? "Replaced save" : "Save found", side, esc, "found")}</div><p>${found.replaced ? "Restoring replaces the progress on this device with it, and the next upload sends it to your cloud save." : "Restoring replaces the progress on this device with it, and this device keeps saving to the same code."}</p><div class="settings-actions cloud-sync-actions">${btn(found.replaced ? "Restore this save" : "Use the save I found", "cloud-restore-confirm", "", "main-action")}${btn("Cancel", "close")}</div>`;
}

// Two devices on one code (NickDemon, Discord 2026-12-01): both saves changed since they last matched, so the player
// picks one before anything uploads or downloads. Each line is its own text so the 8 languages translate it.
const count = (value) =>
  Math.max(0, Math.floor(Number(value) || 0)).toLocaleString("en-US");
// Shadow Betting's own short form (K, M, B, T...) without loading the minigame's model at the start.
const coins = (value) => {
  const units = [
    "",
    "K",
    "M",
    "B",
    "T",
    "Qa",
    "Qi",
    "Sx",
    "Sp",
    "Oc",
    "No",
    "Dc",
  ];
  let amount = Math.max(0, Number(value) || 0),
    unit = 0;
  while (amount >= 1000 && unit < units.length - 1) {
    amount /= 1000;
    unit++;
  }
  return unit
    ? (Math.floor(amount * 100) / 100).toLocaleString("en-US") + units[unit]
    : Math.floor(amount).toLocaleString("en-US");
};
// One save of a choice between two, listing what it has; cls "found" fills it in the accent colour.
export function cloudSyncSideMarkup(title, side, esc, cls = "") {
  const when = side.savedAt ? new Date(side.savedAt).toLocaleString() : "";
  const rows = [
    when ? `Last saved: ${when}` : "",
    `Duelists unlocked: ${count(side.characters)}`,
    `Achievements: ${count(side.achievements)}`,
    `Runs: ${count(side.runs)}`,
    `Wins: ${count(side.wins)}`,
    side.coins !== null && side.coins !== undefined
      ? `Shadow Betting coins: ${coins(side.coins)}`
      : "",
    side.inRun ? "A run in progress" : "",
    side.modded ? `Modded save: ${side.modded.join(", ")}` : "",
  ].filter(Boolean);
  return `<section class="cloud-sync-side ${cls}"><h3>${esc(title)}</h3>${side.platform && title !== "This device" ? `<p class="muted">${esc(`Saved from: ${side.platform}`)}</p>` : ""}<ul>${rows.map((row) => `<li>${esc(row)}</li>`).join("")}</ul></section>`;
}
// The "saves are different" choice (see the comment above): keep the cloud save or the one on this device.
export function cloudSyncMarkup(found, esc) {
  return `<p>Your cloud save and this device's save are different.</p><p class="muted">Both changed since they last matched. Choose the save to keep; the other one is kept on this device as a backup.</p><div class="cloud-sync-sides">${cloudSyncSideMarkup("Cloud save", found.cloud, esc)}${cloudSyncSideMarkup("This device", found.device, esc)}</div><div class="settings-actions cloud-sync-actions"><button type="button" data-cloud-sync="cloud">Use cloud save</button><button type="button" data-cloud-sync="device">Keep this device's save</button></div>`;
}

// The first-start offer to turn on cloud save.
export function cloudFirstBootMarkup(btn) {
  return `<p>Turn on cloud save to keep a copy of your progress online. You get a code to save on your PC, and that code brings your save back on any device or browser.</p><p class="muted">Your save is encrypted on this device, so nobody without your code can read it. You can change this later in Settings.</p><div class="settings-actions cloud-first-actions">${btn("Turn on cloud save", "cloud-first-on", "", "main-action")}${btn("I have a code", "cloud-restore-open")}${btn("Not now", "cloud-first-later")}</div>`;
}

// Copies the code to the clipboard: whether it worked, and the message to show.
export async function copyCloudCode(code) {
  const copied = await copyText(code);
  return {
    copied,
    text: copied
      ? "Code copied."
      : "Copy failed. Select the code and copy it yourself.",
  };
}

// A text file on PC, an image on Android (the app can save images, not text files).
// Saves the code for the player; returns the message to show. 1000x420 image on Android, .txt download elsewhere.
export async function saveCloudCode(code) {
  if (globalThis.ShadowNative?.saveDeckImage) {
    const canvas = document.createElement("canvas");
    canvas.width = CODE_IMAGE_WIDTH;
    canvas.height = CODE_IMAGE_HEIGHT;
    const context = canvas.getContext("2d");
    context.fillStyle = "#102833";
    context.fillRect(0, 0, CODE_IMAGE_WIDTH, CODE_IMAGE_HEIGHT);
    context.fillStyle = "#ffffff";
    context.font = "600 40px Georgia,serif";
    context.textAlign = "center";
    context.fillText(
      "YGO Rogue Duelist cloud save code",
      CODE_IMAGE_CENTER,
      90,
    );
    context.fillStyle = "#ffffff";
    context.font = '800 96px "Courier New",monospace';
    context.fillText(code, CODE_IMAGE_CENTER, 230);
    context.fillStyle = "#b9d2da";
    context.font = "28px Arial,sans-serif";
    context.fillText(
      "Settings › Saved Data › Restore from code",
      CODE_IMAGE_CENTER,
      320,
    );
    context.fillText(
      "Keep this private: it unlocks your save.",
      CODE_IMAGE_CENTER,
      365,
    );
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(Error("Could not prepare the image.")),
        "image/png",
      ),
    );
    return saveDeckImage(blob, "YGO Rogue cloud save code");
  }
  const text = `YGO Rogue Duelist cloud save code: ${code}\r\n\r\nTo get your save back, open Settings, Saved Data, Restore from code and type it in.\r\nKeep this code private: anyone with it can open your save.\r\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" })),
    link = document.createElement("a");
  link.href = url;
  link.download = "YGO Rogue cloud save code.txt";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  return "Text file download started.";
}
