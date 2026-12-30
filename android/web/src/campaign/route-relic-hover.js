// Relic details on hover on the opponent screen (user, 2026-12-23: "show relic details on hover in the next opponent
// screen"). Pointing a mouse at a relic chip (the shop relic beside each Shop boost) shows the same details as tapping
// it: picture, price, effect and fusion hint, in a small card beside the chip. Touch screens keep the tap window.
// Cheap: one element, filled only when the pointer moves onto another chip; no listeners on the chips themselves.
// Dec 24 (OGMagikarps, Discord; "will do the hover thing"): a GUARANTEED PACK button gets the same card with the pack's
// picture, description and rarest cards (`pack(pid)`), so nobody has to open and close every pack to compare them.
// Dec 26: the relic pictures in Run History too.
// Dec 29: a hidden coin feat in the coin list after a duel (`feat(label)`: its condition), on a tap or Enter too. Only
// earned feats have a row there, so nothing gives the others away.
// Dec 28: the pieces listed on a fused relic (`piece(id)`: name and effect), also inside a window.
import { pageRect, pageWidth, pageHeight } from "../ui/ui-zoom.js";

const CHIP =
  ".route-relic-chip[data-relic], .encounter-pack[data-pack], .run-relic[data-relic]";
const PIECE = "[data-fusion-piece]";
const FEAT = "[data-secret-feat]";
const EDGE = 8; // free space kept between the card and the window's edges
const GAP = 10; // between the chip and the card

export function installRouteRelicHover({
  active,
  detail,
  pack = () => "",
  piece = () => "",
  feat = () => "",
}) {
  let tip = null,
    shown = null,
    pressed = null; // the chip whose card this press closed: the click that follows does not open it again
  const hide = () => {
    shown = null;
    if (tip) tip.hidden = true;
  };
  // Dec 25 (tKwNw, Windows at 200% UI Scale; MiZ: "description cuts off at the bottom"): the card was placed with window
  // pixels on a page that UI Scale zooms, so it landed off the screen. Everything here is in page pixels (ui-zoom.js).
  const place = (chip) => {
    tip.style.transform = "";
    const r = pageRect(chip),
      full = pageRect(tip),
      W = pageWidth(),
      H = pageHeight();
    // A card taller than the window (a long effect at 200%) shrinks to fit: it has no scrollbar a hovering mouse could use.
    const fit = Math.min(1, (H - 2 * EDGE) / full.height),
      b = { width: full.width * fit, height: full.height * fit };
    if (fit < 1) tip.style.transform = `scale(${fit})`;
    // Beside the chip where there is room (right, then left), else below or above it; always inside the window.
    let x = r.right + GAP,
      y = r.top + r.height / 2 - b.height / 2;
    if (x + b.width > W - EDGE) x = r.left - GAP - b.width;
    if (x < EDGE) {
      x = Math.min(
        Math.max(EDGE, r.left + r.width / 2 - b.width / 2),
        W - b.width - EDGE,
      );
      y = r.bottom + GAP;
      if (y + b.height > H - EDGE) y = r.top - GAP - b.height;
    }
    y = Math.min(Math.max(EDGE, y), H - b.height - EDGE);
    tip.style.left = Math.round(x) + "px";
    tip.style.top = Math.round(y) + "px";
  };
  const show = (chip) => {
    const {
        relic,
        pack: packId,
        fusionPiece,
        secretFeat,
      } = chip?.dataset || {},
      inWindow = fusionPiece || secretFeat;
    if (!chip || (!inWindow && !active())) return hide();
    if (shown === chip) return;
    const isPack = !relic && !inWindow;
    let html;
    if (secretFeat) html = feat(secretFeat);
    else if (fusionPiece) html = piece(fusionPiece);
    else html = isPack ? pack(packId) : detail(relic);
    if (!html) return hide();
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "route-relic-hover";
      tip.setAttribute("role", "tooltip");
      // A picture that arrives late makes the card taller: place it again (load events do not bubble, so capture).
      tip.addEventListener?.("load", () => shown && place(shown), true);
    }
    // An open window covers the page, so its card has to be inside it.
    const parent = (inWindow && chip.closest("dialog")) || document.body;
    if (tip.parentNode !== parent) parent.append(tip);
    shown = chip;
    tip.classList.toggle("route-pack-hover", isPack);
    tip.innerHTML = html;
    tip.hidden = false;
    place(chip);
  };
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType && e.pointerType !== "mouse") return;
    show(e.target.closest?.(`${CHIP}, ${PIECE}, ${FEAT}`));
  });
  addEventListener("pointerdown", () => (pressed = shown), {
    capture: true,
    passive: true,
  });
  document.addEventListener("click", (e) => {
    const chip = e.target.closest?.(FEAT);
    if (chip && chip !== pressed) show(chip);
    pressed = null;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches?.(FEAT)) show(e.target);
  });
  for (const name of ["pointerdown", "scroll", "resize"])
    addEventListener(name, hide, { capture: true, passive: true });
  return { hide };
}
