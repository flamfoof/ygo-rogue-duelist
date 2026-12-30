// The turn banner (user, 2026-12-29): a slanted band in the player's colour sweeps across the field with the duelist's
// portrait on it. Imported by mobile.js. The band and everything on it leave the field completely before it is removed.
import { showBanner, wallMs } from "./duel-motion.js";
import { assetURL } from "../core/startup-assets.js";
const BAND_MS = 1150;
const COLORS = ["#2f6fd6", "#c22f55"];
// Past 100% the band, as wide as the field and slanted, is out of sight.
const OUTSIDE_PERCENT = 108;
const HELD = [{ opacity: 1 }, { opacity: 1 }];
// Shows `label` for `player` (0 = you, enters from the left; 1 = the opponent, from the right). sprite: the duelist's
// portrait file, left out when unknown. Returns the banner's animation, or null while a stronger banner is up.
export function showTurnBand(field, { label, player, sprite }) {
  const banner = document.createElement("div"),
    band = document.createElement("div"),
    text = document.createElement("strong");
  banner.className = "duel-cue turn-band" + (player === 1 ? " enemy" : "");
  banner.setAttribute("role", "status");
  banner.style.setProperty("--band-color", COLORS[player] || COLORS[0]);
  band.className = "turn-band-strip";
  text.textContent = label;
  if (sprite) {
    const picture = document.createElement("img");
    picture.alt = "";
    picture.addEventListener("error", () => picture.remove());
    picture.src = assetURL(`assets/${sprite}`);
    band.append(picture);
  }
  band.append(text);
  banner.append(band);
  const shown = showBanner(field, banner, {
    visibleMs: BAND_MS,
    priority: 2,
    frames: HELD,
  });
  if (!shown) return null;
  const from = player === 1 ? OUTSIDE_PERCENT : -OUTSIDE_PERCENT;
  band.animate(
    [
      {
        transform: `translateX(${from}%)`,
        easing: "cubic-bezier(.1,.8,.2,1)",
      },
      { transform: "translateX(0)", offset: 0.24, easing: "linear" },
      {
        transform: `translateX(${-from * 0.015}%)`,
        offset: 0.76,
        easing: "cubic-bezier(.7,0,.9,.5)",
      },
      { transform: `translateX(${-from}%)`, offset: 0.98 },
      { transform: `translateX(${-from}%)` },
    ],
    { duration: wallMs(BAND_MS), fill: "forwards" },
  );
  return shown;
}
