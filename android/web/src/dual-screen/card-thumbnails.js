// Small pictures for the second screen's selected card. A mod's card pictures are blob URLs, which only the game's own
// window can read, so the panel gets a small data URL instead (xToto on Discord, 2027-01-01: cards added by mods showed
// only their name and text there). Only the selected card is drawn, and only once.
const WIDTH = 240; // px: wide enough for the panel's card, about 15 KB
const QUALITY = 0.75;
const MAX_KEPT = 60; // pictures remembered, the oldest is dropped first

async function drawSmall(src) {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.round(
    (WIDTH * picture.naturalHeight) / picture.naturalWidth,
  );
  canvas.getContext("2d").drawImage(picture, 0, 0, WIDTH, canvas.height);
  return canvas.toDataURL("image/webp", QUALITY);
}

/**
 * thumbnail(src): the small data URL of a blob picture, or "" for any other picture and while it is still being drawn.
 * The companion reads the game again twice a second, so a finished picture shows by itself.
 */
export function createThumbnails(draw = drawSmall) {
  const kept = new Map();
  return (src) => {
    if (typeof src !== "string" || !src.startsWith("blob:")) return "";
    if (!kept.has(src)) {
      if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value);
      kept.set(src, "");
      draw(src).then(
        (small) => kept.set(src, small),
        () => {}, // a broken picture stays without one
      );
    }
    return kept.get(src);
  };
}
