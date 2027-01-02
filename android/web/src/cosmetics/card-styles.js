// Card styles (Cosmetics › Card Style): anime style cards (user, 2026-12-25) RUSH Duel cards (user, 2026-12-29)
// and early OCG prints (user, 2026-12-30).
// While one is chosen, every card picture the game shows through mobile.js's image(id) (duels, hand, deck editor, packs,
// shop) becomes its picture in that style, drawn once by its <style>-card-art.js and kept in Cache Storage,
// so a device draws each card once. Until a picture is ready the standard one shows and is swapped on screen when it
// lands. "Standard cards" (the default) does nothing here.
// Cost: one card at a time in idle time, like localized-cards.js; a phone takes ~20-40 ms per card.
// Imported by mobile.js: setupCardStyles, styledImage, warmStyledCards, refreshStyledCards,
// cardStylePreview.
import {
  animeFrameKind,
  drawAnimeCard,
  frameFile,
  tokenFrame,
} from "./anime-card-art.js";
import {
  drawRushCard,
  RUSH_NUMBER_FONT,
  rushFrameKind,
} from "./rush-card-art.js";
import { drawOcgCard } from "./ocg-card-art.js";
import { printedText } from "../cards/localized-cards.js";
import { cardFacesReady } from "../cards/randomized-card-art.js";
import { currentLanguage } from "../core/i18n.js";
import { releasePicture } from "../cards/released-pictures.js";

// Each style: its folder of frames, how a card picks its frame, and its drawing.
// render: raise when the drawing changes, so cached pictures are drawn again (anime 9: round Spell and Trap symbols).
// printed: what the picture shows beside the art and the card's numbers, or null when the style cannot draw the card.
const STYLES = {
  anime: {
    render: 9,
    folder: "anime-card-frames",
    frameKind: animeFrameKind,
    frameFile,
    frameFrom: (image, kind) => (kind === "token" ? tokenFrame(image) : image),
    printed: () => ({}),
    fonts: () => loadFont('20px "YGO Matrix SC"'),
    draw: drawAnimeCard,
  },
  rush: {
    render: 1,
    folder: "rush-card-frames",
    frameKind: rushFrameKind,
    frameFile: (kind) => kind,
    frameFrom: (image) => image,
    printed: printedText,
    fonts: () =>
      Promise.all([
        loadFont(`20px "${RUSH_NUMBER_FONT}"`),
        cardFacesReady(currentLanguage()),
      ]),
    draw: drawRushCard,
  },
  ocg: {
    render: 1,
    folder: "ocg-card-frames",
    frameKind: rushFrameKind,
    frameFile: (kind) => kind,
    frameFrom: (image) => image,
    printed: printedText,
    fonts: () =>
      Promise.all([
        loadFont('20px "YGO Matrix Book"'),
        cardFacesReady(currentLanguage()),
      ]),
    draw: drawOcgCard,
  },
};
const loadFont = (spec) => document.fonts?.load(spec).catch(() => {});
// The chosen style, or undefined for standard cards: <html> has the class "<style>-cards" while it is on
// (display-options.js sets it from the saved setting).
const chosenStyle = () =>
  Object.keys(STYLES).find((style) =>
    document.documentElement.classList.contains(`${style}-cards`),
  );
// Whether cards are shown in a style of their own (hd-card-art.js leaves those alone).
export const styledCardsOn = () => !!chosenStyle();
// The Card Style previews in Cosmetics (mobile.js cardStyleSetting) keep their own pictures.
const PREVIEW_ATTRIBUTE = "data-card-style-preview";
const PICTURE_TYPE = "image/jpeg";
const QUALITY = 0.85; // JPEG quality of the drawn pictures
const ENCODE_TIMEOUT_MS = 8000; // a worker that has not answered by then is given up
const CACHE_NAME = "ygo-anime-cards";
const MAX_CACHED = 900; // pictures kept (~25 MB at most)
const MAX_URLS = 300; // blob URLs held in memory
const TRIM_EVERY_PUTS = 50; // the cache is trimmed after this many new pictures
const URGENT_WAIT_MS = 1200; // a card a screen shows waits at most this long for idle time
const IDLE_FALLBACK_MS = 60; // the wait where requestIdleCallback is missing
const MAX_TRIES = 3; // a picture that could not be drawn (a file that did not load) is tried this often
const FNV_OFFSET_BASIS = 0x811c9dc5; // FNV-1a 32-bit start value
const FNV_PRIME = 0x01000193; // FNV-1a 32-bit prime

let cardOf = () => null,
  sourceOf = (id) => `assets/cards/${id}.jpg`,
  standardOf = sourceOf,
  cache = null,
  puts = 0,
  running = false,
  scheduled = false,
  encoder, // the worker that compresses pictures: undefined before the first one, null where it does not work
  encodeId = 0;
const drawn = new Map(), // id -> {url, card, facts, look, picture}, see publish() (insertion order = age)
  previews = new Map(), // look -> blob URL of the Cosmetics preview
  failed = new Map(), // id -> {card, tries}: the card record that could not be drawn, and how often
  asked = new Set(), // wanted by a screen, being looked up in the cache
  urgent = new Set(), // wanted by a screen now and not in the cache: to be drawn
  encoding = new Map(), // picture number -> what to do with its blob, while the worker has it
  later = new Set(), // the run's deck, drawn in spare time
  frames = new Map(); // "style/kind", or "style/markers" -> Promise of its loaded image
const MARKERS = "markers"; // a style's sheet of Attributes and Levels, loaded like a frame
// A picture belongs to a style; styles that print the card's text also to the player's language.
const lookOf = (style) =>
  STYLES[style]?.printed === printedText
    ? `${style}-${currentLanguage()}`
    : style;

// mobile.js passes {card, source, standard}: the card record by id, the picture to take the art from (the scan, or a
// mod's) and the picture shown without this look (the translated one in another language).
export function setupCardStyles({ card, source, standard }) {
  cardOf = card;
  sourceOf = source;
  standardOf = standard;
}

// The card's picture in the chosen style, or undefined (the caller shows the standard one); schedules a missing one.
export function styledImage(id) {
  if (!chosenStyle()) return undefined;
  if (isDrawn(id)) return drawn.get(id).url;
  if (eligible(id) && !urgent.has(id) && !asked.has(id)) request(id);
  return undefined;
}

// A picture from an earlier session shows as soon as it is read, without waiting for idle time; only a missing one joins
// the drawing queue (Discord, 2026-12-27: the standard card flashed first on every screen).
async function request(id) {
  later.delete(id);
  asked.add(id);
  const found = await showCached(id).catch(() => false);
  asked.delete(id);
  if (found || !chosenStyle()) return;
  urgent.add(id);
  schedule();
}

// The run's cards, drawn in spare time so the deck editor and the duel find them ready.
export function warmStyledCards(ids) {
  if (!chosenStyle() || !ids) return;
  for (const raw of ids) {
    const id = Number(raw);
    if (eligible(id) && !isDrawn(id) && !urgent.has(id)) later.add(id);
  }
  if (later.size) schedule();
}

// After the setting changes: pictures of the style before go back to the standard ones, and the new style's are drawn
// as screens ask for them.
export function refreshStyledCards() {
  const idOf = new Map();
  for (const [id, { url }] of drawn) idOf.set(url, id);
  drawn.clear();
  failed.clear();
  urgent.clear();
  later.clear();
  for (const img of document.images) {
    const id = idOf.get(img.getAttribute("src"));
    if (id !== undefined) img.src = styledImage(id) || standardOf(id);
  }
  for (const [url, id] of idOf)
    releasePicture(url, () => styledImage(id) || standardOf(id));
}

// A card's picture in a style for the Cosmetics preview, drawn now whichever style is chosen.
export async function cardStylePreview(id, style) {
  const look = lookOf(style);
  if (!previews.has(look)) {
    const { blob } = await pictureOf(id, cardOf(id), style);
    previews.set(look, URL.createObjectURL(blob));
  }
  return previews.get(look);
}

const eligible = (id) => id > 0 && !!cardOf(id) && failedTries(id) < MAX_TRIES;
const failedTries = (id) => {
  const entry = failed.get(id);
  return entry?.card === cardOf(id) ? entry.tries : 0;
};

// Is this card's picture ready? Randomized cards reuse the ids of an earlier run or Draft, so an id alone would show the
// old card's picture (a Field Spell as a monster, a Level 6 with three stars; Discord, 2026-12-27).
function isDrawn(id) {
  const entry = drawn.get(id),
    style = chosenStyle();
  if (!entry || entry.look !== lookOf(style)) return false;
  const card = cardOf(id);
  if (entry.card === card) return true;
  if (!card || entry.facts !== signature(id, card, style)) return false;
  entry.card = card; // the same card in a new record: the next check is the quick one
  return true;
}

const idle = globalThis.requestIdleCallback
  ? (callback, timeout) =>
      requestIdleCallback(callback, timeout ? { timeout } : undefined)
  : (callback) => setTimeout(callback, IDLE_FALLBACK_MS);
// Starts the draw loop: cards a screen shows within URGENT_WAIT_MS, the deck's warm-up in true idle time.
function schedule() {
  if (scheduled || running) return;
  scheduled = true;
  idle(step, urgent.size ? URGENT_WAIT_MS : 0);
}
// Draws the next card a screen wants, else the next of the run's deck.
async function step() {
  scheduled = false;
  const from = urgent.size ? urgent : later,
    id = from.values().next().value;
  if (id === undefined || !chosenStyle()) return;
  from.delete(id);
  running = true;
  try {
    await make(id);
  } catch (error) {
    failed.set(id, { card: cardOf(id), tries: failedTries(id) + 1 });
    console.warn("Styled card picture", id, error?.message || error);
  } finally {
    running = false;
    if (urgent.size || later.size) schedule();
  }
}

// Loads an image and resolves with it once decoded.
const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error("Could not load " + src));
    image.src = src;
  });
const frameImage = (style, kind) => {
  const key = `${style}/${kind}`,
    { folder, frameFile, frameFrom } = STYLES[style];
  if (!frames.has(key))
    frames.set(
      key,
      loadImage(`assets/${folder}/${frameFile(kind)}.webp`).then((image) =>
        frameFrom(image, kind),
      ),
    );
  return frames.get(key);
};
// A frame that did not load is asked for again with the next card, or every card of its kind would stay undrawn.
const frameOrRetry = (style, kind) =>
  frameImage(style, kind).catch((error) => {
    frames.delete(`${style}/${kind}`);
    throw error;
  });
// FNV-1a over what the picture shows, so a changed card or art gets a new cache entry instead of the old picture.
function hash(text) {
  let hashValue = FNV_OFFSET_BASIS;
  for (let i = 0; i < text.length; i++) {
    hashValue ^= text.charCodeAt(i);
    hashValue = Math.imul(hashValue, FNV_PRIME);
  }
  return (hashValue >>> 0).toString(36);
}
// Where a card's art comes from. A randomized card's own picture is drawn later and has the rainbow in it already, so its
// art is taken from the card that lends it.
const artSource = (id, card) =>
  card.randomized
    ? `assets/cards/${card.randomized.art_from}.jpg`
    : sourceOf(id);
// What the picture depends on: its art and the card's printed facts, the text too where the style prints it.
function signature(id, card, style) {
  const data = card.data || {},
    text = STYLES[style].printed(card) || {};
  return [
    STYLES[style].render,
    artSource(id, card),
    card.randomized ? "random" : "",
    data.type,
    data.level ?? card.level,
    data.attribute,
    data.attack ?? card.atk,
    data.defense ?? card.defense,
    ...Object.values(text),
  ].join("|");
}
const cacheKey = (id, facts, style) => `${style}-card/${id}-${hash(facts)}.jpg`;
// Cache Storage, opened once; null where the browser has none.
const openCache = () =>
  (cache ??= globalThis.caches
    ? caches.open(CACHE_NAME).catch(() => null)
    : Promise.resolve(null));
// Mod pictures are blob: URLs that change every session; they are drawn again instead of cached.
const storeFor = async (source) =>
  source.startsWith("blob:") ? null : openCache();

// Shows the card's picture from Cache Storage; false when it is not there.
async function showCached(id) {
  const card = cardOf(id),
    style = chosenStyle();
  if (!card || !style) return false;
  const facts = signature(id, card, style),
    store = await storeFor(artSource(id, card)),
    response = await store?.match(cacheKey(id, facts, style));
  if (!response) return false;
  await publish(id, card, facts, style, await response.blob());
  return true;
}
// Produces one card's picture: from Cache Storage when present, else drawn and saved, then swapped on screen.
async function make(id) {
  const card = cardOf(id),
    style = chosenStyle();
  if (!card || !style) throw Error("no card or style");
  if (isDrawn(id)) return;
  const { facts, blob } = await pictureOf(id, card, style);
  await publish(id, card, facts, style, blob);
}
// A card's picture in a style, from Cache Storage or drawn and saved there: {facts, blob}.
async function pictureOf(id, card, style) {
  const facts = signature(id, card, style),
    source = artSource(id, card),
    key = cacheKey(id, facts, style),
    store = await storeFor(source),
    saved = await store?.match(key).catch(() => null);
  if (saved) return { facts, blob: await saved.blob() };
  const blob = await drawBlob(card, source, style);
  if (store) await save(store, key, blob);
  return { facts, blob };
}
// Makes a picture the card's own and shows it. `picture` stays referenced: the browser then has the image at hand, and a
// screen that shows it has no empty frame first.
async function publish(id, card, facts, style, blob) {
  if (isDrawn(id) || style !== chosenStyle()) return;
  const url = URL.createObjectURL(blob),
    picture = await loadImage(url);
  drawn.delete(id); // a reused id's old picture: the new one counts as the newest
  drawn.set(id, { url, card, facts, look: lookOf(style), picture });
  forget(id);
  swapOnScreen(id, url);
}
// Draws the picture and encodes it as a JPEG blob.
async function drawBlob(card, source, style) {
  const { frameKind, printed, fonts, draw } = STYLES[style],
    text = printed(card);
  if (!text) throw Error("nothing to print");
  const [scan, frame, markers] = await Promise.all([
    loadScan(source),
    frameOrRetry(style, frameKind(card)),
    frameOrRetry(style, MARKERS),
    fonts(),
  ]);
  const canvas = draw(document.createElement("canvas"), {
    card,
    scan,
    frame,
    markers,
    text,
    lang: currentLanguage(),
  });
  const blob = await encodePicture(canvas);
  scan.close?.();
  canvas.width = canvas.height = 0;
  return blob;
}

// The scan as an ImageBitmap, which the browser decodes in the background; as an image where that is not possible.
async function loadScan(source) {
  try {
    return await createImageBitmap(await (await fetch(source)).blob());
  } catch {
    return loadImage(source);
  }
}

// The canvas as a JPEG blob, compressed in a worker; on this thread where the browser cannot.
async function encodePicture(canvas) {
  const blob = await encodeInWorker(canvas).catch(() => null);
  if (blob) return blob;
  encoder?.terminate();
  encoder = null;
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (encoded) => (encoded ? resolve(encoded) : reject(Error("encode"))),
      PICTURE_TYPE,
      QUALITY,
    ),
  );
}
async function encodeInWorker(canvas) {
  if (encoder === undefined) encoder = startEncoder();
  if (!encoder) return null;
  const bitmap = await createImageBitmap(canvas),
    id = ++encodeId;
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish(id, null), ENCODE_TIMEOUT_MS);
    encoding.set(id, (blob) => {
      clearTimeout(timer);
      resolve(blob);
    });
    encoder.postMessage({ id, bitmap, type: PICTURE_TYPE, quality: QUALITY }, [
      bitmap,
    ]);
  });
}
// Hands a picture (null: it failed) to the card that waits for it.
function finish(id, blob) {
  encoding.get(id)?.(blob || null);
  encoding.delete(id);
}
function startEncoder() {
  if (!globalThis.Worker || !globalThis.OffscreenCanvas) return null;
  try {
    const worker = new Worker(
      new URL("./picture-encoder-worker.js", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }) => finish(data.id, data.blob);
    worker.onerror = () => {
      for (const id of [...encoding.keys()]) finish(id, null);
    };
    return worker;
  } catch {
    return null;
  }
}
// Stores a picture, trimming the oldest every TRIM_EVERY_PUTS new ones.
async function save(store, key, blob) {
  await store
    .put(key, new Response(blob, { headers: { "Content-Type": PICTURE_TYPE } }))
    .catch(() => {});
  if (++puts % TRIM_EVERY_PUTS) return;
  const keys = await store.keys().catch(() => []);
  for (const request of keys.slice(0, Math.max(0, keys.length - MAX_CACHED)))
    await store.delete(request).catch(() => {});
}
// Pictures already on screen change over now: the card's own picture and the standard one. A randomized card without its
// own picture yet shows its art donor's scan, which may also be the real card on this screen; that one is left alone.
function swapOnScreen(id, url) {
  const source = sourceOf(id);
  if (cardOf(id)?.randomized && !source.startsWith("blob:")) return;
  const standard = standardOf(id);
  for (const img of document.images) {
    const src = img.getAttribute("src");
    if (
      (src === source || src === standard) &&
      !img.hasAttribute(PREVIEW_ATTRIBUTE)
    )
      img.src = url;
  }
}
// Blob URLs beyond MAX_URLS are released unless a picture on screen still uses them (the cache keeps the bytes).
function forget(keep) {
  if (drawn.size <= MAX_URLS) return;
  const shown = new Set();
  for (const img of document.images) shown.add(img.getAttribute("src"));
  for (const [id, { url }] of drawn) {
    if (drawn.size <= MAX_URLS) break;
    if (id === keep || shown.has(url)) continue;
    drawn.delete(id);
    releasePicture(url, () => styledImage(id) || standardOf(id));
  }
}
