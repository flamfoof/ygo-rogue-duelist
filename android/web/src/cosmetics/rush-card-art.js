// Draws one card in the RUSH Duel style (Cosmetics › Card Style, user 2026-12-29): large art in the RUSH frame of its card
// type, the Level badge and ATK/DEF bar over the art, then the type line and the effect. Name and text are in the player's
// language, through the same text code as the translated cards. The frames, icons and number font are 9558able's "Rush Duel
// Template (Standard Version)" (DeviantArt), in assets/rush-card-frames: <kind>.webp at the drawn size, its art window
// cut out, and markers.webp; their name on the frame stays. A randomized card gets the standard style's rainbow.
// Used by card-styles.js, which caches the pictures; drawRushCard, rushFrameKind and RUSH_NUMBER_FONT are the exports.
import {
  ART_WASH,
  rainbowFrame,
  rainbowWash,
  randomMarker,
} from "../cards/randomized-card-art.js";
import {
  cardFonts,
  drawFittedText,
  drawRtlBracket,
  drawRtlFitted,
  squeezed,
} from "../cards/localized-card-art.js";

// The picture's size (pixels), like the anime and translated pictures. Positions below are pixels of this picture.
const WIDTH = 432;
const HEIGHT = 630;
// The art window, [x0, y0, x1, y1], and the art box of the game's scans as fractions (left and side of the scan's width,
// top of its height).
const WINDOW = [20, 60, 411, 452];
const SCAN_ART_LEFT = 0.123;
const SCAN_ART_TOP = 0.184;
const SCAN_ART_SIDE = 0.754;
// markers.webp: a row of Attributes (with SPELL and TRAP), a row of Level badges 0-12, then the ATK/DEF bar followed by
// the Spell/Trap icons. Each entry is the cells' top and size in the sheet.
const ATTRIBUTE_CELL = { y: 0, w: 56, h: 56 };
const LEVEL_CELL = { y: 56, w: 66, h: 75 };
const BAR_CELL = { x: 0, y: 131, w: 349, h: 29 };
const ICON_CELL = { x: 360, y: 131, w: 24, h: 24 };
const MAX_LEVEL = 12;
// Where those parts go on the card (their top left corner).
const ATTRIBUTE_AT = [354, 22];
const LEVEL_AT = [24, 375];
const BAR_AT = [58, 421];
// Text: left edge, baseline and widest line of the name and the type line; the effect's box.
const NAME = { x: 25, y: 51, width: 324, size: 29 };
const TYPE_LINE = { x: 31, y: 474, width: 318, size: 18, icon: 18 };
const TEXT_BOX = { left: 31, right: 402, top: 481, room: 97 };
const TEXT_MIN = 5;
const TEXT_MAX = 18;
// The name's size in the CJK and Arabic fonts; NAME.size is for the Latin fallback, and card faces grow by nameScale.
const CJK_NAME_SIZE = 27;
// ATK and DEF numbers: right edge of each, shared baseline, widest number.
const ATK_RIGHT = 226;
const DEF_RIGHT = 358;
const STAT_Y = 449;
const STAT_SIZE = 31;
const STAT_WIDTH = 76;
const STAT_OUTLINE = 3;
export const RUSH_NUMBER_FONT = "YGO Rush Numbers";
const INK = "#0d0a08";
// The "?" of a randomized card, left of the notch under the Attribute.
const RANDOM_MARK_AT = [384, 112];
const MARKER_FONT = "YGO Matrix SC";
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
// Level is the low byte; Pendulum Scales sit in the higher bytes.
const LEVEL_MASK = 0xff;
// EDOPro ATTRIBUTE_* flags -> their cell; Spells and Traps have their own.
const ATTRIBUTE_CELLS = {
  0x1: 0, // EARTH
  0x2: 1, // WATER
  0x4: 2, // FIRE
  0x8: 3, // WIND
  0x10: 4, // LIGHT
  0x20: 5, // DARK
  0x40: 6, // DIVINE
};
const SPELL_CELL = 7;
const TRAP_CELL = 8;
// Spell and Trap sub-types in the sheet's order.
const ICON_TYPES = [
  0x20000, // Continuous
  0x10000, // Quick-Play
  0x40000, // Equip
  TYPE_RITUAL,
  0x80000, // Field
  0x100000, // Counter
];

const typeOf = (card) => Number(card?.data?.type) || 0;

// The frame a card uses: the name of its file in assets/rush-card-frames.
export function rushFrameKind(card) {
  const type = typeOf(card);
  if (type & TYPE_SPELL) return "spell";
  if (type & TYPE_TRAP) return "trap";
  if (type & TYPE_TOKEN) return "token";
  if (type & TYPE_FUSION) return "fusion";
  if (type & TYPE_RITUAL) return "ritual";
  if (type & TYPE_SYNCHRO) return "synchro";
  if (type & TYPE_XYZ) return "xyz";
  return type & (TYPE_EFFECT | TYPE_LINK) ? "effect" : "normal";
}

// Draws the card on canvas from its scan (the art), its frame and the markers sheet, all loaded images. text is what the
// card prints ({name, desc, line, flavor}, localized-cards.js printedText) in the language lang. Returns the canvas.
export function drawRushCard(
  canvas,
  { card, scan, frame, markers, text, lang },
) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  drawArt(ctx, scan);
  if (card.randomized) rainbowWash(ctx, WINDOW, ART_WASH);
  ctx.drawImage(frame, 0, 0, WIDTH, HEIGHT);
  const type = typeOf(card),
    isSpellTrap = type & (TYPE_SPELL | TYPE_TRAP);
  if (!isSpellTrap) drawMonsterFacts(ctx, card, type, markers);
  drawAttribute(ctx, card, type, markers);
  const fonts = cardFonts(lang);
  ctx.fillStyle = ctx.strokeStyle = INK;
  ctx.textBaseline = "alphabetic";
  ctx.direction = fonts.rtl ? "rtl" : "ltr";
  ctx.textAlign = fonts.rtl ? "right" : "left";
  drawName(ctx, text.name, fonts);
  drawTypeLine(ctx, text.line, fonts, isSpellTrap ? type : 0, markers);
  drawFittedText(ctx, text.desc, {
    ...TEXT_BOX,
    min: TEXT_MIN,
    max: TEXT_MAX,
    flavor: text.flavor,
    fonts,
  });
  if (card.randomized) {
    randomMarker(ctx, ...RANDOM_MARK_AT, WIDTH, MARKER_FONT);
    rainbowFrame(ctx, WIDTH, HEIGHT);
  }
  return canvas;
}

// The scan's square art box, stretched over the frame's window.
function drawArt(ctx, scan) {
  const side = scan.width * SCAN_ART_SIDE,
    [left, top, right, bottom] = WINDOW;
  ctx.drawImage(
    scan,
    scan.width * SCAN_ART_LEFT,
    scan.height * SCAN_ART_TOP,
    side,
    side,
    left,
    top,
    right - left,
    bottom - top,
  );
}

// One part of the markers sheet at its own size, with its top left corner at (x, y).
function drawPart(ctx, markers, sheetX, { y: sheetY, w, h }, x, y) {
  ctx.drawImage(markers, sheetX, sheetY, w, h, x, y, w, h);
}

// The Level badge and the bar with ATK and DEF. A Token's record has them beside its data (content.tokenCards).
function drawMonsterFacts(ctx, card, type, markers) {
  const { level, attack, defense } = card.data || {};
  drawPart(ctx, markers, BAR_CELL.x, BAR_CELL, ...BAR_AT);
  // A Link Monster has no Level and no DEF.
  if (!(type & TYPE_LINK)) {
    const shown = Math.min((level ?? card.level) & LEVEL_MASK, MAX_LEVEL);
    drawPart(ctx, markers, shown * LEVEL_CELL.w, LEVEL_CELL, ...LEVEL_AT);
    drawStat(ctx, DEF_RIGHT, defense ?? card.defense);
  }
  drawStat(ctx, ATK_RIGHT, attack ?? card.atk);
}

function drawAttribute(ctx, card, type, markers) {
  const cell =
    type & TYPE_SPELL
      ? SPELL_CELL
      : type & TYPE_TRAP
        ? TRAP_CELL
        : ATTRIBUTE_CELLS[Number(card.data?.attribute) || 0];
  if (cell === undefined) return;
  const x = cell * ATTRIBUTE_CELL.w;
  drawPart(ctx, markers, x, ATTRIBUTE_CELL, ...ATTRIBUTE_AT);
}

// One ATK or DEF number, white with a dark outline, ending at `right`; "?" below zero.
function drawStat(ctx, right, value) {
  const number = Number(value) || 0;
  ctx.font = `${STAT_SIZE}px "${RUSH_NUMBER_FONT}",sans-serif`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.lineWidth = STAT_OUTLINE;
  ctx.strokeStyle = INK;
  ctx.fillStyle = "#fff";
  const text = number < 0 ? "?" : String(number);
  ctx.strokeText(text, right, STAT_Y, STAT_WIDTH);
  ctx.fillText(text, right, STAT_Y, STAT_WIDTH);
}

function drawName(ctx, name, fonts) {
  const { x, y, width } = NAME,
    base = fonts.cjk || fonts.rtl ? CJK_NAME_SIZE : NAME.size,
    size = Math.round(base * (fonts.large ? fonts.nameScale : 1));
  if (fonts.rtl) {
    const right = x + width;
    drawRtlFitted(ctx, name, right, y, width, size, fonts.name, fonts.weight);
    return;
  }
  ctx.font = `${fonts.weight} ${size}px ${fonts.name}`;
  squeezed(ctx, name, x, y, width);
}

// "[Dragon/Effect]", or "[Spell Card" with the sub-type's icon before the closing bracket.
function drawTypeLine(ctx, line, fonts, spellTrapType, markers) {
  const { x, y, width, size, icon } = TYPE_LINE,
    iconCell = ICON_TYPES.findIndex((bit) => spellTrapType & bit),
    drawIcon = (left) =>
      ctx.drawImage(
        markers,
        ICON_CELL.x + iconCell * ICON_CELL.w,
        ICON_CELL.y,
        ICON_CELL.w,
        ICON_CELL.h,
        left,
        y - icon + 3,
        icon,
        icon,
      );
  if (fonts.rtl) {
    const drawn = drawRtlBracket(
      ctx,
      line,
      x + width,
      y,
      width,
      size,
      fonts.type,
      fonts.weight,
    );
    if (iconCell >= 0) drawIcon(drawn.left - icon - 2);
    return;
  }
  const [open, close] = fonts.cjk ? "【】" : "[]";
  ctx.font = `${fonts.weight} ${size}px ${fonts.type}`;
  if (iconCell < 0) {
    squeezed(ctx, open + line + close, x, y, width);
    return;
  }
  const room = width - icon - ctx.measureText(close).width,
    end = x + Math.min(ctx.measureText(open + line).width, room);
  squeezed(ctx, open + line, x, y, room);
  drawIcon(end + 2);
  ctx.fillText(close, end + icon + 4, y);
}
