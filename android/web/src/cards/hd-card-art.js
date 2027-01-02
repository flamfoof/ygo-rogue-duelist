// HD card art (Settings > Display; user, 2026-12-31): full-size card pictures the player downloads once in the Android,
// Windows and Linux apps, for the places that show one card large. The app downloads and keeps the files (HdCardArt.java,
// HdCardArt.cs); this module asks it for them and swaps the sharp picture in. The browser version has no bridge, so
// nothing here runs there.
// Cost: the list of packs is read when the first large card opens, one picture is loaded per card opened, and only the
// last few stay decoded. Lists, hands and the field keep the small pictures.
// Imported by mobile.js and hd-card-art-window.js.
import { drawTranslatedCard } from "./localized-cards.js";
import { releasePicture } from "./released-pictures.js";

// Written by tools/hd_card_art.py: {tag, packs: [{name, bytes, sha256, ids}]}.
const MANIFEST_URL = "hd-card-art.json";
const MAX_READY = 6; // decoded pictures kept (about 4 MB of memory each)
const LOW_MEMORY_GB = 2; // devices with this much memory or less keep the small pictures
// A translated card is drawn anew from the HD scan; stepping quickly through a list must not draw every card.
const TRANSLATE_DELAY_MS = 350;
const LARGE_CARD = "data-large-card";

let loading = null, // the first read of the list and the app's state
  manifest = null,
  state = null,
  available = new Set(), // ids of the cards in installed packs
  options = { usesScan: () => false, language: () => "en", shown: () => "" };
const ready = new Map(); // "language/id" -> {url, image}, oldest first

// The installed app's function, or null in the browser and in app versions without it.
function bridge() {
  const app = [globalThis.ShadowDesktop, globalThis.ShadowNative].find(
    (candidate) => typeof candidate?.hdCardArt === "function",
  );
  return app ? (op, data) => app.hdCardArt(op, data) : null;
}

// Whether this app can download HD card art; decides if Settings shows it.
export const hdCardArtOffered = () => !!bridge();

// mobile.js passes {usesScan(id): whether the card shows its ordinary scan (no mod, randomized or styled picture),
// language(): the player's language, shown(id): the ordinary picture}.
export function setupHdCardArt(given) {
  options = given;
}

// Why this device keeps the small pictures: "compatibility", "memory", or "" when it can show HD ones.
export function hdCardArtBlocked() {
  if (document.documentElement.classList.contains("compatibility-mode"))
    return "compatibility";
  return navigator.deviceMemory <= LOW_MEMORY_GB ? "memory" : "";
}

// Sends "state", "start", "pause" or "delete" to the app and keeps the state it answers: {base, free, packs, running,
// pack, received, error}. Android answers JSON text, the desktop apps a promise of an object.
async function ask(op, data = "") {
  const answer = await bridge()(op, data);
  const next = typeof answer === "string" ? JSON.parse(answer) : answer;
  if (!next) throw Error("The app did not understand the HD card art request.");
  state = next;
  const installed = new Set(state.packs);
  available = new Set(
    manifest.packs
      .filter((pack) => installed.has(pack.name))
      .flatMap((pack) => pack.ids),
  );
  return hdCardArtStatus();
}

// Reads the list of packs and the app's state once; a failed read is tried again the next time.
function load() {
  loading ??= (async () => {
    const response = await fetch(MANIFEST_URL);
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    manifest = await response.json();
    await ask("state");
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

const sum = (rows, value) => rows.reduce((total, row) => total + value(row), 0);

// What is installed and what is missing, from the list of packs and the app's last answer.
export function hdCardArtStatus() {
  const done = manifest.packs.filter((pack) => state.packs.includes(pack.name)),
    current = manifest.packs.find(
      (pack) => pack.name === state.pack && !done.includes(pack),
    ),
    received = current ? Number(state.received) || 0 : 0,
    share = current ? received / current.bytes : 0;
  return {
    running: !!state.running,
    error: state.error || "",
    free: Number(state.free) || 0,
    cards: sum(manifest.packs, (pack) => pack.ids.length),
    bytes: sum(manifest.packs, (pack) => pack.bytes),
    doneCards:
      sum(done, (pack) => pack.ids.length) +
      Math.floor(share * (current?.ids.length || 0)),
    doneBytes: sum(done, (pack) => pack.bytes) + received,
    largestPack: Math.max(...manifest.packs.map((pack) => pack.bytes)),
    complete: done.length === manifest.packs.length,
  };
}

// Asks the app how the download is going.
export async function readHdCardArt() {
  await load();
  return ask("state");
}

// Downloads the packs that are missing; a partly downloaded one continues where it stopped.
export async function startHdCardArt() {
  await load();
  const packs = manifest.packs
    .filter((pack) => !state.packs.includes(pack.name))
    .map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 }));
  return ask("start", JSON.stringify({ tag: manifest.tag, packs }));
}

// Stops the download and keeps what is there.
export const pauseHdCardArt = () => ask("pause");

// Deletes every HD picture from the device.
export async function deleteHdCardArt() {
  const status = await ask("delete");
  for (const key of [...ready.keys()]) drop(key);
  return status;
}

const keyOf = (id) => `${options.language()}/${id}`;

function drop(key) {
  const { url } = ready.get(key);
  ready.delete(key);
  if (url.startsWith("blob:"))
    releasePicture(url, () => options.shown(Number(key.split("/")[1])));
}

const usable = (id) =>
  !!bridge() && !hdCardArtBlocked() && options.usesScan(Number(id));

// The picture for a large view of a card: the HD one when it is loaded already, else `shown`.
export const largePicture = (id, shown) =>
  (usable(id) && ready.get(keyOf(id))?.url) || shown;

async function loadPicture(url) {
  const image = new Image();
  image.crossOrigin = "anonymous"; // the Windows app serves them from a host of their own; canvases need this
  image.decoding = "async";
  image.src = url;
  await image.decode();
  return image;
}

// Loads one card's HD picture, with its text in the player's language, and remembers it. `wanted` is asked before the
// slow drawing. Null when the card has none or is no longer wanted.
async function prepare(id, wanted) {
  await load();
  if (!available.has(Number(id))) return null;
  const key = keyOf(id);
  if (!ready.has(key)) {
    let url = `${state.base}${id}.webp`,
      image = await loadPicture(url);
    if (options.language() !== "en") {
      await new Promise((resolve) => setTimeout(resolve, TRANSLATE_DELAY_MS));
      if (!wanted() || key !== keyOf(id)) return null;
      const blob = await drawTranslatedCard(Number(id), image);
      if (blob) {
        url = URL.createObjectURL(blob);
        image = await loadPicture(url);
      }
    }
    if (ready.has(key)) URL.revokeObjectURL(url);
    else ready.set(key, { url, image });
  }
  const entry = ready.get(key);
  // Asked for again: the newest once more.
  ready.delete(key);
  ready.set(key, entry);
  for (const oldest of [...ready.keys()].slice(0, -MAX_READY)) drop(oldest);
  return key === keyOf(id) ? entry.url : null;
}

const onScreen = (id) => [
  ...document.querySelectorAll(`img[${LARGE_CARD}="${id}"]`),
];

// Gives the large card pictures inside `root` (img[data-large-card="<id>"]) their HD version once it is loaded. The
// ordinary picture shows until then, and stays when the card has no HD version or it could not be read.
export function showHdPictures(root) {
  if (!bridge()) return;
  for (const img of root.querySelectorAll(`img[${LARGE_CARD}]`)) {
    const id = img.getAttribute(LARGE_CARD);
    if (!usable(id)) continue;
    prepare(id, () => onScreen(id).length > 0)
      .then((url) => {
        if (!url || !usable(id)) return;
        for (const shown of onScreen(id))
          if (shown.getAttribute("src") !== url) shown.src = url;
      })
      .catch(() => {});
  }
}
