// Blob pictures of cards (translated: localized-cards.js, anime and RUSH style: card-styles.js) are released when too many are
// held. A released one that still reaches the screen, from a window drawn earlier say, would show as a broken image:
// here it gets a stand-in instead. Only image errors run this.
const MAX_RELEASED = 2000; // revoked URLs remembered
// Revoked blob URL -> a function that gives the picture to show now.
const released = new Map();

// Revokes a blob URL and remembers what to show in its place.
export function releasePicture(url, standIn) {
  URL.revokeObjectURL(url);
  if (released.size > MAX_RELEASED) released.clear();
  released.set(url, standIn);
}

globalThis.document?.addEventListener?.(
  "error",
  (event) => {
    const img = event.target,
      standIn = img?.tagName === "IMG" && released.get(img.getAttribute("src"));
    if (standIn) img.src = standIn();
  },
  true,
);
