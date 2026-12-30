// The hexagons that close over the screen when a new run starts and open again on the character screen (user, 2026-12-30).
// They are the flat cells of the main menu's background and move like them, only faster: every cell grows in and shrinks
// away on its own, in a wave across the screen. Used by mobile.js. All cells are drawn on one canvas.
import { newEffectsOn } from "../duel/duel-motion.js";
import { pageHeight, pageWidth } from "./ui-zoom.js";
// The background's own sizes, colours and smallest scale (tools/background-export/renderer.js, scene "hex").
const RADIUS_SHARE = 0.08; // of the screen's height
const SMALLEST_SCALE = 0.2;
const DARKEST_PERCENT = 11;
const SHADE_RANGE = 5;
const LINE_COLOR = "#a4d9e729";
// One cell's own movement, and how long the wave needs from the first cell to the last.
const CELL_MS = 170;
const WAVE_MS = 270;
// A frame that took longer than this counts as this long, so a slow screen change never skips the opening.
const LONGEST_FRAME_MS = 34;
// A screen that takes longer than this to appear is shown loading, without the cover.
const LONGEST_COVER_MS = 1600;
const SHARPEST_RATIO = 1.5; // canvas pixels per page pixel, at most
let playing = false;

const shareOf = (value, highest) => (highest ? value / highest : 0);
// The cells that cover width x height, each with its place in the closing and the opening wave (0 first, 1 last).
export function hexagonCells(width, height) {
  const radius = height * RADIUS_SHARE,
    columnStep = radius * 1.5,
    rowStep = radius * Math.sqrt(3),
    cells = [];
  for (let col = 0; (col - 1) * columnStep < width; col++)
    for (let row = 0; (row - 1) * rowStep < height; row++)
      cells.push({
        x: col * columnStep,
        y: row * rowStep + ((col % 2) * rowStep) / 2,
        closing: col + row,
        opening: (col * columnStep) / width + 1 - (row * rowStep) / height,
        color: `hsl(200 45% ${DARKEST_PERCENT + Math.random() * SHADE_RANGE}%)`,
      });
  for (const wave of ["closing", "opening"]) {
    const places = cells.map((cell) => cell[wave]),
      first = Math.min(...places),
      span = Math.max(...places) - first;
    for (const cell of cells) cell[wave] = shareOf(cell[wave] - first, span);
  }
  return { radius, cells };
}
// How far a cell at `place` of the wave has moved after `ms`: 0 not started, 1 done, slowing down towards the end.
export function cellProgress(ms, place) {
  const linear = Math.min(1, Math.max(0, (ms - place * WAVE_MS) / CELL_MS));
  return 1 - (1 - linear) ** 2;
}
function makeCanvas() {
  const canvas = document.createElement("canvas"),
    width = pageWidth(),
    height = pageHeight(),
    ratio = Math.min(devicePixelRatio || 1, SHARPEST_RATIO);
  canvas.className = "hexagon-curtain";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const pen = canvas.getContext("2d");
  pen.scale(ratio, ratio);
  document.body.append(canvas);
  return { canvas, pen, width, height, ...hexagonCells(width, height) };
}
// Draws one cell at `shown` (0 hidden, 1 full size and solid).
function drawCell(pen, { x, y, color }, radius, shown) {
  if (!shown) return;
  const size = radius * (SMALLEST_SCALE + (1 - SMALLEST_SCALE) * shown);
  pen.beginPath();
  for (let corner = 0; corner < 6; corner++) {
    const angle = (corner * Math.PI) / 3;
    pen.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
  }
  pen.closePath();
  pen.globalAlpha = shown;
  pen.fillStyle = pen.strokeStyle = color;
  pen.fill();
  pen.stroke(); // closes the hairline between two neighbours
  pen.strokeStyle = LINE_COLOR;
  pen.stroke();
}
// Moves every cell through the wave "closing" (they appear) or "opening" (they disappear).
function playWave({ pen, width, height, radius, cells }, wave) {
  return new Promise((resolve) => {
    let elapsed = 0,
      last = null;
    const frame = (now) => {
      elapsed += last === null ? 0 : Math.min(LONGEST_FRAME_MS, now - last);
      last = now;
      pen.clearRect(0, 0, width, height);
      for (const cell of cells) {
        const moved = cellProgress(elapsed, cell[wave]);
        drawCell(pen, cell, radius, wave === "closing" ? moved : 1 - moved);
      }
      if (elapsed < WAVE_MS + CELL_MS && !document.hidden)
        requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}
// Resolves once `app` shows another screen, a window opens in `dialog`, or the change has taken too long.
function screenChanged(app, dialog) {
  let stop;
  const changed = new Promise((resolve) => {
    const timer = setTimeout(resolve, LONGEST_COVER_MS),
      watcher = new MutationObserver(resolve);
    watcher.observe(app, { childList: true });
    watcher.observe(dialog, { attributes: true, attributeFilter: ["open"] });
    stop = () => {
      clearTimeout(timer);
      watcher.disconnect();
    };
  });
  return { changed, stop };
}
// Covers the screen, runs change() and uncovers the new screen. Resolves with change()'s result. Performance and
// Compatibility mode, reduced motion, Legacy Animations and a second press while it plays change the screen without it.
export async function withHexagonCurtain({ app, dialog, change }) {
  if (playing || !newEffectsOn() || document.hidden) return change();
  playing = true;
  const curtain = makeCanvas();
  await playWave(curtain, "closing");
  const { changed, stop } = screenChanged(app, dialog),
    result = Promise.resolve().then(change);
  Promise.race([changed, result.catch(() => {})]).then(async () => {
    stop();
    curtain.canvas.classList.add("leaving");
    await playWave(curtain, "opening");
    curtain.canvas.remove();
    playing = false;
  });
  return result;
}
