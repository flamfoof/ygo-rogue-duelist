// Cards flying into the deck (user, 2026-12-29): bought cards from their shop tile to the Edit deck button, and a card
// tapped in the split deck editor from one pane to the other. Imported by mobile.js.
import { motionPreferences, overlay, transient } from "../duel/duel-motion.js";
import { pageRect } from "../ui/ui-zoom.js";
const TO_BUTTON_MS = 520;
const TO_PANE_MS = 280;
const STAGGER_MS = 80;
const MOST_FLIGHTS = 6;
const SNAP_MS = 260;
const still = () => {
  const { reduced, lite } = motionPreferences();
  return reduced || lite;
};
const middle = (rect) => ({
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});
// True when the rect is at least partly inside `view`.
const inView = (rect, view) =>
  rect.width > 0 && rect.bottom > view.top && rect.top < view.bottom;
// A copy of picture `src` over `from`, flown to the middle of `to` on a small arc and ending at `scale`.
function fly(src, from, to, { scale, duration, delay = 0, fade = 1 }) {
  const card = overlay(from, "deck-flight");
  card.style.backgroundImage = `url("${src}")`;
  const start = middle(from),
    end = middle(to),
    x = end.x - start.x,
    y = end.y - start.y;
  return transient(
    card,
    [
      { transform: "none", opacity: 1 },
      {
        transform: `translate(${x * 0.45}px,${y * 0.45 - 40}px) scale(${(1 + scale) / 2 + 0.1}) rotate(-5deg)`,
        opacity: 1,
        offset: 0.45,
      },
      {
        transform: `translate(${x}px,${y}px) scale(${scale})`,
        opacity: fade,
      },
    ],
    { duration, delay, easing: "ease-in-out", fill: "backwards" },
  );
}
// Flies the pictures of the bought shop tiles into the deck button, which gives a small jump.
export function flyPurchases(pictures, button) {
  if (!button || still()) return;
  const to = pageRect(button);
  const flights = pictures.slice(0, MOST_FLIGHTS).map((img, index) =>
    fly(img.currentSrc || img.src, pageRect(img), to, {
      scale: 0.14,
      duration: TO_BUTTON_MS,
      delay: index * STAGGER_MS,
      fade: 0.5,
    }),
  );
  flights[0]?.finished.then(
    () =>
      button.animate(
        [{ scale: "1" }, { scale: "1.14", offset: 0.3 }, { scale: "1" }],
        { duration: 280 },
      ),
    () => {},
  );
}
// Notes a tapped card of the split deck editor (element `tile`, card id `code`) before the editor is redrawn; null when
// nothing will fly.
export function tappedCard(tile, code) {
  const img = tile.querySelector("img");
  if (!img || still() || !tile.closest(".deck-split")) return null;
  return {
    code,
    src: img.currentSrc || img.src,
    at: pageRect(img),
    toDeck: !tile.closest(".deck-pane"),
  };
}
// Flies the noted cards into the other pane, after the redraw. pool[index] is the card id of the tile data-pick=index.
export function flyAcross(cards, area, pool) {
  for (const card of cards.slice(0, MOST_FLIGHTS)) {
    const pane = area?.querySelector(
        card.toDeck ? ".deck-pane" : ".collection-pane",
      ),
      tile = [...(pane?.querySelectorAll("[data-pick]") || [])].find(
        (item) => pool[+item.dataset.pick] === card.code,
      ),
      img = tile?.querySelector("img");
    if (img) flyInto(card, img, pane);
  }
}
// One card of flyAcross: its tile in `pane` stays hidden until the flying copy lands on it. A place scrolled out of
// view gets no flight.
function flyInto(card, img, pane) {
  const to = pageRect(img);
  if (!inView(to, pageRect(pane))) return;
  img
    .closest("[data-pick]")
    .animate([{ opacity: 0 }, { opacity: 0 }], { duration: TO_PANE_MS });
  fly(card.src, card.at, to, {
    scale: to.width / card.at.width,
    duration: TO_PANE_MS,
  }).finished.then(
    () =>
      transient(
        overlay(to, "deck-snap"),
        [
          { opacity: 1, transform: "scale(.96)" },
          { opacity: 0, transform: "scale(1.14)" },
        ],
        { duration: SNAP_MS, easing: "ease-out" },
      ),
    () => {},
  );
}
