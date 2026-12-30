// Draws one card in the anime style (Cosmetics › Card Style, user 2026-12-25): the art alone, large, in the anime
// frame of its card type, with Level stars, the Attribute and ATK/DEF for monsters. Spells and Traps show only their
// frame's own icon, without the symbol of their kind (user, 2026-12-27). A randomized card gets the
// standard style's rainbow, a Token the Normal frame in grey (2026-12-27). The frames, stars and Attributes are MOMMOS's
// (Discord, "Anime Style Card Art"), in assets/anime-card-frames: <kind>.webp at the drawn size and markers.webp.
// Used by card-styles.js, which caches the pictures; drawAnimeCard, animeFrameKind, frameFile and tokenFrame are the exports.
import {
  ART_WASH,
  rainbowFrame,
  rainbowWash,
  randomMarker,
} from "../cards/randomized-card-art.js";

// The picture's size (pixels): 1.5x the 288x420 scans, like the translated pictures (localized-cards.js).
const ANIME_WIDTH = 432;
const ANIME_HEIGHT = 630;
// Fractions of the frame (measured on MOMMOS's 742x1077 frames): the transparent art window [x0, y0, x1, y1].
const WINDOW = [17 / 742, 16 / 1077, 725 / 742, 725 / 1077];
// The art box of the game's scans (square, inside its thin border): left and side as fractions of the scan's width,
// top as a fraction of its height.
const SCAN_ART_LEFT = 0.123;
const SCAN_ART_TOP = 0.184;
const SCAN_ART_SIDE = 0.754;
// The art is drawn this many pixels past the window on each side, so no gap shows under the frame's edge.
const ART_BLEED = 2;
// Level stars: row centre (fraction of height), star diameter and step (fractions of width). The row is centred on the
// card, as the anime prints it (user, 2026-12-25, from a Tag Force card); a long row never passes STAR_RIGHT, just
// left of the Attribute.
const STAR_ROW_Y = 828 / 1077;
const STAR_SIZE = 44 / 742;
const STAR_STEP = 47 / 742;
const STAR_RIGHT = 590 / 742;
const MAX_STARS = 12;
// Attribute: centre and diameter (fractions of width), large enough to read its small kana.
const ATTRIBUTE_X = 642 / 742;
const ATTRIBUTE_SIZE = 82 / 742;
// markers.webp: one row of square cells of this many pixels, the seven Attributes and then the Level star.
const MARKER_CELL = 84;
const STAR_CELL = 7;
// ATK and DEF: centres of the two boxes' light insides (x 70-332 and 412-676, y 898-1013 of the 742x1077 frame).
const ATK_X = 201 / 742;
const DEF_X = 544 / 742;
const STAT_Y = 955.5 / 1077;
// Stat digits: font size and the widest they may be (fractions of width).
// Stat digits fill most of their box, as on the anime cards (user, 2026-12-25).
const STAT_SIZE = 128 / 742;
const STAT_MAX_WIDTH = 236 / 742;
// The card-name typeface (Matrix small caps, as on the card titles; user, 2026-12-25).
const STAT_FONT = '"YGO Matrix SC","Times New Roman",Georgia,serif';
const INK = "#1a120a";
// EDOPro TYPE_* flags.
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_EFFECT = 0x20;
const TYPE_FUSION = 0x40;
const TYPE_RITUAL = 0x80;
const TYPE_SYNCHRO = 0x2000;
const TYPE_TOKEN = 0x4000;
const TYPE_XYZ = 0x800000;
const TYPE_LINK = 0x4000000;
// The "?" of a randomized card: its centre, in from the art window's top right corner (fraction of width).
const MARKER_INSET = 0.06;
const MARKER_FONT = "YGO Matrix SC";
// The colour a Token's frame takes: the grey of the printed Token cards.
const TOKEN_GREY = "#808080";
// Level is the low byte; Pendulum Scales sit in the higher bytes.
const LEVEL_MASK = 0xff;
// ATK/DEF below zero is "?" (Slifer, Ra).
const UNKNOWN_STAT = 0;
// Matrix SC draws "?" at small-caps height; this brings it to the digits' height.
const UNKNOWN_SCALE = 1.5;
// The Egyptian Gods (card ids) have their own frames.
const GOD_FRAMES = { 10000000: "obelisk", 10000010: "ra", 10000020: "slifer" };
// EDOPro ATTRIBUTE_* flags -> their cell in markers.webp.
const ATTRIBUTE_CELLS = {
  0x1: 0, // EARTH
  0x2: 1, // WATER
  0x4: 2, // FIRE
  0x8: 3, // WIND
  0x10: 4, // LIGHT
  0x20: 5, // DARK
  0x40: 6, // DIVINE
};

// The frame a card uses: "token" (tokenFrame) or one of the files in assets/anime-card-frames.
export function animeFrameKind(card) {
  const type = Number(card?.data?.type) || 0;
  if (GOD_FRAMES[card?.id]) return GOD_FRAMES[card.id];
  if (type & TYPE_SPELL) return "spell";
  if (type & TYPE_TRAP) return "trap";
  if (type & TYPE_FUSION) return "fusion";
  if (type & TYPE_RITUAL) return "ritual";
  if (type & TYPE_SYNCHRO) return "synchro";
  if (type & TYPE_XYZ) return "xyz";
  if (type & TYPE_TOKEN) return "token";
  return type & (TYPE_EFFECT | TYPE_LINK) ? "effect" : "normal";
}

// The file a frame is loaded from; a Token's is made from the Normal one.
export const frameFile = (kind) => (kind === "token" ? "normal" : kind);

// The Token frame: the Normal Monster frame without its colour. Drawn once, then kept (card-styles.js). Blend modes
// rather than ctx.filter, which the Linux app's WebKit lacks.
export function tokenFrame(normalFrame) {
  const canvas = document.createElement("canvas");
  canvas.width = ANIME_WIDTH;
  canvas.height = ANIME_HEIGHT;
  const ctx = canvas.getContext("2d");
  const drawFrame = () =>
    ctx.drawImage(normalFrame, 0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  drawFrame();
  ctx.globalCompositeOperation = "saturation";
  ctx.fillStyle = TOKEN_GREY;
  ctx.fillRect(0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  // The fill also covered the art window; only the frame's own pixels stay.
  ctx.globalCompositeOperation = "destination-in";
  drawFrame();
  return canvas;
}

// Draws the card on canvas from its scan (the art), its frame and the markers strip, all loaded images; returns the canvas.
export function drawAnimeCard(canvas, { card, scan, frame, markers }) {
  canvas.width = ANIME_WIDTH;
  canvas.height = ANIME_HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  drawArt(ctx, scan);
  if (card.randomized) rainbowWash(ctx, artWindow(), ART_WASH);
  ctx.drawImage(frame, 0, 0, ANIME_WIDTH, ANIME_HEIGHT);
  const type = Number(card.data?.type) || 0;
  if (!(type & (TYPE_SPELL | TYPE_TRAP)))
    drawMonsterFacts(ctx, card, type, markers);
  if (card.randomized) drawRandomLook(ctx);
  return canvas;
}

// The frame's art window in pixels, [x0, y0, x1, y1].
const artWindow = () => [
  WINDOW[0] * ANIME_WIDTH,
  WINDOW[1] * ANIME_HEIGHT,
  WINDOW[2] * ANIME_WIDTH,
  WINDOW[3] * ANIME_HEIGHT,
];

// Level, Attribute, ATK and DEF. A Token's record has them beside its data, not in it (content.tokenCards).
function drawMonsterFacts(ctx, card, type, markers) {
  const { level, attribute, attack, defense } = card.data || {};
  if (!(type & TYPE_LINK))
    drawStars(ctx, markers, (level ?? card.level) & LEVEL_MASK);
  drawAttribute(ctx, markers, Number(attribute) || 0);
  drawStat(ctx, ATK_X, attack ?? card.atk);
  // A Link Monster has no DEF.
  if (!(type & TYPE_LINK)) drawStat(ctx, DEF_X, defense ?? card.defense);
}

// A randomized card's rainbow edge and "?", as on the standard card.
function drawRandomLook(ctx) {
  const [, top, right] = artWindow(),
    inset = MARKER_INSET * ANIME_WIDTH;
  randomMarker(ctx, right - inset, top + inset, ANIME_WIDTH, MARKER_FONT);
  rainbowFrame(ctx, ANIME_WIDTH, ANIME_HEIGHT);
}

// The scan's square art box, stretched over the frame's window.
function drawArt(ctx, scan) {
  const side = scan.width * SCAN_ART_SIDE,
    x = WINDOW[0] * ANIME_WIDTH - ART_BLEED,
    y = WINDOW[1] * ANIME_HEIGHT - ART_BLEED,
    w = (WINDOW[2] - WINDOW[0]) * ANIME_WIDTH + 2 * ART_BLEED,
    h = (WINDOW[3] - WINDOW[1]) * ANIME_HEIGHT + 2 * ART_BLEED;
  ctx.drawImage(
    scan,
    scan.width * SCAN_ART_LEFT,
    scan.height * SCAN_ART_TOP,
    side,
    side,
    x,
    y,
    w,
    h,
  );
}

// One cell of the markers strip, centred at x on the star row and `size` pixels wide.
function drawMarker(ctx, markers, cell, x, size) {
  ctx.drawImage(
    markers,
    cell * MARKER_CELL,
    0,
    MARKER_CELL,
    MARKER_CELL,
    x - size / 2,
    STAR_ROW_Y * ANIME_HEIGHT - size / 2,
    size,
    size,
  );
}

// The anime's round orange-red Level stars, centred above the ATK/DEF boxes.
function drawStars(ctx, markers, level) {
  const count = Math.min(level, MAX_STARS),
    size = STAR_SIZE * ANIME_WIDTH,
    step = STAR_STEP * ANIME_WIDTH,
    rowWidth = (count - 1) * step + size,
    right = Math.min((ANIME_WIDTH + rowWidth) / 2, STAR_RIGHT * ANIME_WIDTH);
  for (let i = 0; i < count; i++)
    drawMarker(
      ctx,
      markers,
      STAR_CELL,
      right - size / 2 - (count - 1 - i) * step,
      size,
    );
}

// The Attribute's disc, right of the stars.
function drawAttribute(ctx, markers, attribute) {
  const cell = ATTRIBUTE_CELLS[attribute];
  if (cell === undefined) return;
  drawMarker(
    ctx,
    markers,
    cell,
    ATTRIBUTE_X * ANIME_WIDTH,
    ATTRIBUTE_SIZE * ANIME_WIDTH,
  );
}

// One ATK or DEF number centred in its box; "?" below zero.
function drawStat(ctx, centreX, value) {
  const number = Number(value),
    text =
      number < UNKNOWN_STAT
        ? "?"
        : String(Number.isFinite(number) ? number : 0),
    size = STAT_SIZE * ANIME_WIDTH * (text === "?" ? UNKNOWN_SCALE : 1),
    maxWidth = STAT_MAX_WIDTH * ANIME_WIDTH;
  ctx.font = `${Math.round(size)}px ${STAT_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  // Centred on the drawn digits themselves: "middle" centres the font's em box, which sits the digits low.
  const ink = ctx.measureText(text),
    y =
      STAT_Y * ANIME_HEIGHT +
      (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2;
  ctx.fillText(text, centreX * ANIME_WIDTH, y, maxWidth);
}
