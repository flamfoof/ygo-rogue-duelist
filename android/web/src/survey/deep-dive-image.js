// The picture a player can copy or save after the last dive: total depth, one bar per dive and every card they found. It
// never names their answers, so it spoils nothing for friends who still want to play.
import { t } from "../core/i18n.js";
import { assetURL } from "../core/startup-assets.js";
import { num } from "./survey-150k-format.js";

const SIZE = 1200,
  EDGE = 50,
  SITE = "ygo-rogue.pages.dev";
const GRID_TOP = 400,
  GRID_BOTTOM = 1130,
  GRID_GAP = 10;
const CARD_RATIO = 614 / 421,
  CARD_MAX = 200;
// By card rarity, 0 Common to 4 Secret Rare.
const RARITY_GLOW = [null, "#8fc4ea", "#a98bef", "#ef8bc4", "#ffffff"];
// Top to bottom of the picture, from the surface to the deep.
const WATER = [
  [0, "#2b86bd"],
  [0.22, "#145a8f"],
  [0.5, "#0a3560"],
  [1, "#03101f"],
];
const BAR = { top: 288, height: 16, gap: 12, label: 340 };
const BELL = { x: 1045, y: 148, radius: 96 };

// A loaded picture, or null if it is missing (the picture is drawn without it).
async function loadPicture(path) {
  const image = new Image();
  image.src = assetURL(path);
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}
// A card's small picture; the few cards without one use the full one.
const loadCard = async (id) =>
  (await loadPicture(`assets/cards-thumb/${id}.jpg`)) ||
  loadPicture(`assets/cards/${id}.jpg`);

// The columns and size that show `count` cards as large as possible.
export function cardGrid(count) {
  const width = SIZE - EDGE * 2,
    height = GRID_BOTTOM - GRID_TOP;
  let best = { size: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const size = Math.min(
      CARD_MAX,
      (width - GRID_GAP * (columns - 1)) / columns,
      (height - GRID_GAP * (rows - 1)) / rows / CARD_RATIO,
    );
    if (size > best.size) best = { size, columns, rows };
  }
  return best;
}
const font = (size, weight = 700) =>
  `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;

function drawSea(context, boss) {
  const water = context.createLinearGradient(0, 0, 0, SIZE);
  for (const [at, color] of WATER) water.addColorStop(at, color);
  context.fillStyle = water;
  context.fillRect(0, 0, SIZE, SIZE);
  if (!boss) return;
  const width = 820;
  context.globalAlpha = 0.28;
  context.drawImage(boss, 190, 480, width, (width * boss.height) / boss.width);
  context.globalAlpha = 1;
}
function drawBell(context, diver) {
  const { x, y, radius } = BELL;
  context.fillStyle = "#8aa4b6";
  context.fillRect(x - 3, 0, 6, y - radius);
  context.save();
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#8ccdec";
  context.fill();
  context.clip();
  if (diver) {
    const width = radius * 2;
    context.drawImage(
      diver,
      x - radius,
      y - radius + 6,
      width,
      (width * diver.height) / diver.width,
    );
  }
  context.restore();
  context.lineWidth = 9;
  context.strokeStyle = "#a9c3d4";
  context.stroke();
}
function drawHeadline(context, total, cards) {
  context.fillStyle = "#bcdff6";
  context.font = font(34, 600);
  context.fillText(t("Deep Dive"), EDGE, 78);
  context.fillStyle = "#fff";
  context.font = font(104);
  context.fillText(`${num(total)} m`, EDGE - 4, 180);
  context.font = font(34, 600);
  context.fillText(`${t("Cards")}: ${cards}`, EDGE, 232);
}
function drawBars(context, depths, deepest) {
  const width =
    (SIZE - EDGE * 2 - BAR.gap * (depths.length - 1)) / depths.length;
  depths.forEach((depth, index) => {
    const left = EDGE + index * (width + BAR.gap);
    context.fillStyle = "rgba(255,255,255,.18)";
    context.fillRect(left, BAR.top, width, BAR.height);
    context.fillStyle = "#bcdff6";
    context.fillRect(left, BAR.top, (width * depth) / deepest, BAR.height);
    context.fillStyle = "#f2f8fc";
    context.font = font(25, 600);
    context.fillText(`${num(depth)} m`, left, BAR.label);
  });
}
// The cards, rarest first, the last row centred.
function drawCards(context, won, images) {
  const { size, columns, rows } = cardGrid(won.length),
    tall = size * CARD_RATIO;
  const top =
    GRID_TOP +
    (GRID_BOTTOM - GRID_TOP - rows * tall - (rows - 1) * GRID_GAP) / 2;
  won.forEach(({ rarity }, index) => {
    if (!images[index]) return;
    const row = Math.floor(index / columns),
      inRow = Math.min(columns, won.length - row * columns);
    const start = (SIZE - inRow * size - (inRow - 1) * GRID_GAP) / 2;
    context.save();
    if (RARITY_GLOW[rarity]) {
      context.shadowColor = RARITY_GLOW[rarity];
      context.shadowBlur = 16;
    }
    context.drawImage(
      images[index],
      start + (index % columns) * (size + GRID_GAP),
      top + row * (tall + GRID_GAP),
      size,
      tall,
    );
    context.restore();
  });
}
// depths: metres of each dive, out of `deepest`. won: [{ id, rarity }] in drawing order. Returns a canvas that
// run-card.js's copyRunCard and saveRunCard accept.
export async function drawDiveImage({ depths, deepest, won, diver, boss }) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  const [bossImage, diverImage, ...cards] = await Promise.all([
    loadPicture(boss),
    loadPicture(diver),
    ...won.map(({ id }) => loadCard(id)),
  ]);
  drawSea(context, bossImage);
  drawBell(context, diverImage);
  drawHeadline(
    context,
    depths.reduce((sum, depth) => sum + depth, 0),
    won.length,
  );
  drawBars(context, depths, deepest);
  if (won.length) drawCards(context, won, cards);
  context.fillStyle = "#bcdff6";
  context.font = font(26, 600);
  context.textAlign = "center";
  context.fillText(`Yu-Gi-Oh! Rogue Duelist · ${SITE}`, SIZE / 2, 1174);
  canvas.dataset.ready = "1";
  return canvas;
}
