// Draws one card as an early OCG print (Cosmetics › Card Style, user 2026-12-30): the name and Attribute in the title box,
// the Level stars or the Spell/Trap line under it, the art, then the small text box beside ATK and DEF. Name and text are
// in the player's language; the frames print 攻撃力 and 守備力 for ATK and DEF, as the user asked. The frames are Deds'
// (Discord), in assets/ocg-card-frames: <kind>.webp at the drawn size, its art window cut out, and markers.webp (MOMMOS's
// Attributes and star, 9558able's Spell/Trap icons). A randomized card gets the standard style's rainbow.
// Used by card-styles.js, which caches the pictures; drawOcgCard is the export. Frame kinds are the RUSH style's.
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

// The picture's size (pixels), like the other styles. Positions below are pixels of this picture.
const WIDTH = 432;
const HEIGHT = 630;
// The art window, [x0, y0, x1, y1], and the art box of the game's scans as fractions (left and side of the scan's width,
// top of its height).
const WINDOW = [64, 145, 375, 484];
const SCAN_ART_LEFT = 0.123;
const SCAN_ART_TOP = 0.184;
const SCAN_ART_SIDE = 0.754;
// markers.webp: a row of Attributes (with SPELL and TRAP), then the Level star followed by the Spell/Trap icons.
const ATTRIBUTE_CELL = 44;
const STAR_CELL = { y: 44, size: 26 };
const ICON_CELL = { x: 40, y: 45, size: 24 };
const ATTRIBUTE_AT = [337, 38];
// The stars run left from the Attribute's side, as on the printed cards.
const STAR_RIGHT = { x: 354, y: 98, step: 26 };
const MAX_STARS = 12;
// Text: left edge, baseline and widest line of the name; the Spell/Trap line ends at `right`.
const NAME = { x: 59, y: 72, width: 272, size: 33 };
const SPELL_TRAP_LINE = { right: 386, y: 121, width: 320, size: 23, icon: 20 };
// The name's size in the CJK and Arabic fonts; NAME.size is for the Latin fallback, and card faces grow by nameScale.
const CJK_NAME_SIZE = 27;
// The insides of the text boxes: beside ATK and DEF, or over the whole width on Spells and Traps.
const MONSTER_TEXT = { left: 63, right: 196, top: 523, bottom: 584 };
const SPELL_TRAP_TEXT = { left: 63, right: 374, top: 524, bottom: 584 };
// The monster's type line on top of its text.
const TYPE_LINE = { size: 10, height: 12 };
const TEXT_MIN = 3;
const TEXT_MAX = 18;
// ATK and DEF numbers: right edge, baselines, widest number. Matrix Small Caps, as on the standard cards.
const STAT = { right: 374, atkY: 549, defY: 581, size: 34, width: 65 };
const STAT_FONT = '"YGO Matrix SC","Times New Roman",serif';
const INK = "#16110c";
// The "?" of a randomized card, in the art window's top right corner.
const RANDOM_MARK_AT = [355, 165];
const MARKER_FONT = "YGO Matrix SC";
// EDOPro TYPE_* flags.
const TYPE_SPELL = 0x2;
const TYPE_TRAP = 0x4;
const TYPE_RITUAL = 0x80;
const TYPE_LINK = 0x4000000;
// Level is the low byte; Pendulum Scales sit in the higher bytes.
const LEVEL_MASK = 0xff;
// EDOPro ATTRIBUTE_* flags in the sheet's order; Spells and Traps follow.
const ATTRIBUTES = [0x1, 0x2, 0x4, 0x8, 0x10, 0x20, 0x40]; // EARTH WATER FIRE WIND LIGHT DARK DIVINE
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

// Draws the card on canvas from its scan (the art), its frame and the markers sheet, all loaded images. text is what the
// card prints ({name, desc, line, flavor}, localized-cards.js printedText) in the language lang. Returns the canvas.
export function drawOcgCard(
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
  const type = Number(card.data?.type) || 0,
    isMonster = !(type & (TYPE_SPELL | TYPE_TRAP)),
    fonts = cardFonts(lang);
  ctx.fillStyle = INK;
  ctx.textBaseline = "alphabetic";
  if (isMonster) drawMonsterFacts(ctx, card, type, markers);
  drawAttribute(ctx, card, type, markers);
  ctx.direction = fonts.rtl ? "rtl" : "ltr";
  ctx.textAlign = fonts.rtl ? "right" : "left";
  drawName(ctx, text.name, fonts);
  if (!isMonster) drawSpellTrapLine(ctx, text.line, fonts, type, markers);
  drawText(ctx, text, fonts, isMonster);
  if (card.randomized) {
    randomMarker(ctx, ...RANDOM_MARK_AT, WIDTH, MARKER_FONT);
    rainbowFrame(ctx, WIDTH, HEIGHT);
  }
  return canvas;
}

// The scan's square art box in the frame's slightly taller window: its sides are cut, nothing is stretched.
function drawArt(ctx, scan) {
  const [left, top, right, bottom] = WINDOW,
    width = right - left,
    height = bottom - top,
    side = scan.width * SCAN_ART_SIDE,
    shown = (side * width) / height;
  ctx.drawImage(
    scan,
    scan.width * SCAN_ART_LEFT + (side - shown) / 2,
    scan.height * SCAN_ART_TOP,
    shown,
    side,
    left,
    top,
    width,
    height,
  );
}

// One square cell of the markers sheet, drawn `size` pixels wide with its top left corner at (x, y).
function drawCell(ctx, markers, sheetX, sheetY, cell, x, y, size = cell) {
  ctx.drawImage(markers, sheetX, sheetY, cell, cell, x, y, size, size);
}

// The Level stars and the ATK and DEF numbers. A Token's record has them beside its data (content.tokenCards).
function drawMonsterFacts(ctx, card, type, markers) {
  const { level, attack, defense } = card.data || {};
  drawStat(ctx, STAT.atkY, attack ?? card.atk);
  if (type & TYPE_LINK) return; // a Link Monster has no Level and no DEF
  drawStat(ctx, STAT.defY, defense ?? card.defense);
  const stars = Math.min((level ?? card.level) & LEVEL_MASK, MAX_STARS),
    { y: sheetY, size } = STAR_CELL;
  for (let i = 0; i < stars; i++)
    drawCell(
      ctx,
      markers,
      0,
      sheetY,
      size,
      STAR_RIGHT.x - i * STAR_RIGHT.step,
      STAR_RIGHT.y,
    );
}

// One ATK or DEF number, ending at STAT.right; "?" below zero.
function drawStat(ctx, y, value) {
  const number = Number(value) || 0;
  ctx.font = `600 ${STAT.size}px ${STAT_FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(number < 0 ? "?" : String(number), STAT.right, y, STAT.width);
}

function drawAttribute(ctx, card, type, markers) {
  const cell =
    type & TYPE_SPELL
      ? SPELL_CELL
      : type & TYPE_TRAP
        ? TRAP_CELL
        : ATTRIBUTES.indexOf(Number(card.data?.attribute));
  if (cell < 0) return;
  const x = cell * ATTRIBUTE_CELL;
  drawCell(ctx, markers, x, 0, ATTRIBUTE_CELL, ...ATTRIBUTE_AT);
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

const bracketsOf = (fonts) => (fonts.cjk ? "【】" : "[]");

// "[Spell Card]" at the right edge, with the sub-type's icon before the closing bracket (left of the line in Arabic).
function drawSpellTrapLine(ctx, line, fonts, type, markers) {
  const { right, y, width, size, icon } = SPELL_TRAP_LINE,
    { weight, type: face } = fonts,
    iconIndex = ICON_TYPES.findIndex((bit) => type & bit),
    iconRoom = iconIndex < 0 ? 0 : icon + 2,
    drawIcon = (left) =>
      drawCell(
        ctx,
        markers,
        ICON_CELL.x + iconIndex * ICON_CELL.size,
        ICON_CELL.y,
        ICON_CELL.size,
        left,
        y - icon + 3,
        icon,
      );
  if (fonts.rtl) {
    const drawn = drawRtlBracket(
      ctx,
      line,
      right,
      y,
      width,
      size,
      face,
      weight,
    );
    if (iconRoom) drawIcon(drawn.left - iconRoom);
    return;
  }
  const [open, close] = bracketsOf(fonts);
  ctx.font = `${weight} ${size}px ${face}`;
  const end = right - ctx.measureText(close).width - iconRoom;
  squeezed(ctx, close, right, y, width, { right: true });
  squeezed(ctx, open + line, end, y, width - iconRoom, { right: true });
  if (iconRoom) drawIcon(end + 1);
}

// The effect at the largest size that fits its box, under the type line on monsters.
function drawText(ctx, text, fonts, isMonster) {
  const { left, right, top, bottom } = isMonster
      ? MONSTER_TEXT
      : SPELL_TRAP_TEXT,
    start = isMonster ? top + TYPE_LINE.height : top;
  if (isMonster) {
    const y = top + TYPE_LINE.size,
      width = right - left,
      { type: face, weight } = fonts;
    if (fonts.rtl)
      drawRtlBracket(
        ctx,
        text.line,
        right,
        y,
        width,
        TYPE_LINE.size,
        face,
        weight,
      );
    else {
      const [open, close] = bracketsOf(fonts);
      ctx.font = `${weight} ${TYPE_LINE.size}px ${face}`;
      squeezed(ctx, open + text.line + close, left, y, width);
    }
  }
  drawFittedText(ctx, text.desc, {
    left,
    right,
    top: start,
    room: bottom - start,
    min: TEXT_MIN,
    max: TEXT_MAX,
    flavor: text.flavor,
    fonts,
  });
}
