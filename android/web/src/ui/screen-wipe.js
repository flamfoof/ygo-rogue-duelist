// The hexagon wipe between main screens (user, 2026-12-29), used by mobile.js around the action that changes the screen.
// It is painted ahead: one strip of hexagon pictures, solid in the middle, that only slides. So the cost is one moving
// layer, drawn at half size and scaled up.
import { assetURL } from "../core/startup-assets.js";
import { motionPreferences } from "../duel/duel-motion.js";
import { pageWidth } from "./ui-zoom.js";
// Sizes of the pictures as drawn, before the strip is scaled up: one column of hexagons, and the ragged edge.
const COLUMN_PX = 70;
const EDGE_PX = 3 * COLUMN_PX;
const STRIP_SCALE = 2;
const COVER_MS = 230;
const UNCOVER_MS = 280;
// A screen that takes longer than this to appear is shown loading, without the cover.
const LONGEST_COVER_MS = 1600;
const PICTURES = [
  "assets/effects/hex-edge.webp",
  "assets/effects/hex-fill.webp",
];
let ready = false,
  strip = null;
// Loads the two pictures; until they are here the screens change with their usual fade.
export function warmScreenWipe() {
  Promise.all(
    PICTURES.map((path) => {
      const img = new Image();
      img.src = assetURL(path);
      return img.decode();
    }),
  ).then(
    () => (ready = true),
    () => {},
  );
}
function makeStrip() {
  const node = document.createElement("div");
  node.className = "screen-wipe";
  node.setAttribute("aria-hidden", "true");
  node.innerHTML = "<div><i></i><b></b><i></i></div>";
  document.body.append(node);
  return node;
}
// The strip's three places (translateX before scaling): right of the screen, over it, left of it. Its solid middle is a
// whole number of columns, so the pictures meet without a seam.
function stripPlaces(node) {
  const screenPx = pageWidth() / STRIP_SCALE,
    solidPx = Math.ceil(screenPx / COLUMN_PX) * COLUMN_PX;
  node.style.setProperty("--solid", solidPx + "px");
  return {
    before: screenPx + "px",
    over: -EDGE_PX + "px",
    after: -(solidPx + 2 * EDGE_PX) + "px",
  };
}
// Slides the strip from one place to another.
const slide = (node, from, to, duration, easing) =>
  node.firstElementChild
    .animate(
      [
        { transform: `scale(${STRIP_SCALE}) translateX(${from})` },
        { transform: `scale(${STRIP_SCALE}) translateX(${to})` },
      ],
      { duration, easing, fill: "forwards" },
    )
    .finished.catch(() => {});
// Covers the screen, runs change(), and uncovers as soon as `app` shows another screen, a window opens in `dialog` or
// change() is done. Resolves with change()'s result; a second change during a wipe runs without one.
export async function wipeScreen({ app, dialog, change }) {
  const { reduced, lite } = motionPreferences();
  if (!ready || strip || reduced || lite || document.hidden) return change();
  const node = (strip = makeStrip()),
    places = stripPlaces(node);
  await slide(
    node,
    places.before,
    places.over,
    COVER_MS,
    "cubic-bezier(.5,0,.8,.6)",
  );
  let uncovered = false;
  const uncover = () => {
    if (uncovered) return;
    uncovered = true;
    clearTimeout(timer);
    watcher.disconnect();
    // A frame for the new screen to be drawn under the cover.
    requestAnimationFrame(() => {
      node.classList.add("leaving");
      slide(
        node,
        places.over,
        places.after,
        UNCOVER_MS,
        "cubic-bezier(.2,.4,.5,1)",
      ).then(() => {
        node.remove();
        strip = null;
      });
    });
  };
  const timer = setTimeout(uncover, LONGEST_COVER_MS),
    watcher = new MutationObserver(uncover);
  watcher.observe(app, { childList: true });
  watcher.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  try {
    return await change();
  } finally {
    uncover();
  }
}
