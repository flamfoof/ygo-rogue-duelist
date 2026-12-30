// The Ritual Summon effect (user, 2026-12-29): a magic circle turns flat on the board, a pillar of light stands on it and
// the monster rises out of it. Imported by mobile.js.
import { overlay, transient, visible } from "./duel-motion.js";
const CIRCLE_MS = 1250;
const RISE_MS = 620;
const RISE_DELAY_MS = 330;
// The circle's width in zone widths, and how flat it lies.
const CIRCLE_SIZE = 3.4;
const CIRCLE_TILT = 0.46;
const POINTS = 6;
// The circle's outline: two rings, a six-pointed star and a mark on each point. Drawn once, then only turned.
const circleMarkup = (() => {
  const corner = (index, radius) => {
    const angle = (index / POINTS) * Math.PI * 2 - Math.PI / 2;
    return [100 + Math.cos(angle) * radius, 100 + Math.sin(angle) * radius].map(
      (value) => value.toFixed(1),
    );
  };
  const triangle = (first) =>
    `<polygon points="${[0, 2, 4].map((step) => corner(first + step, 78).join(",")).join(" ")}"/>`;
  const marks = Array.from({ length: POINTS }, (_, index) => {
    const [x, y] = corner(index, 86);
    return `<circle cx="${x}" cy="${y}" r="6"/>`;
  }).join("");
  return `<svg viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="2"><circle cx="100" cy="100" r="97" stroke-width="3"/><circle cx="100" cy="100" r="78"/><circle cx="100" cy="100" r="36"/>${triangle(0)}${triangle(1)}${marks}</svg>`;
})();
// Plays the effect on the summoned monster's zone. Returns the animations.
export function ritualSummon(zone) {
  const rect = visible(zone),
    img = zone?.querySelector(":scope>img");
  if (!rect) return [];
  const size = rect.width * CIRCLE_SIZE,
    middle = rect.left + rect.width / 2;
  const circle = overlay(
    {
      left: middle - size / 2,
      top: rect.top + rect.height * 0.62 - size / 2,
      width: size,
      height: size,
    },
    "ritual-circle",
    circleMarkup,
  );
  const turn = (scale, angle) =>
    `scaleY(${CIRCLE_TILT}) scale(${scale}) rotate(${angle}deg)`;
  const pillar = overlay(
    {
      left: middle - rect.width * 0.75,
      top: rect.top - rect.height * 1.6,
      width: rect.width * 1.5,
      height: rect.height * 2.5,
    },
    "ritual-pillar",
  );
  const animations = [
    transient(
      circle,
      [
        { opacity: 0, transform: turn(0.5, 0) },
        { opacity: 1, transform: turn(1, 40), offset: 0.22 },
        { opacity: 1, transform: turn(1, 110), offset: 0.75 },
        { opacity: 0, transform: turn(1.15, 140) },
      ],
      { duration: CIRCLE_MS, easing: "linear" },
    ),
    transient(
      pillar,
      [
        { opacity: 0, transform: "scaleX(.1)" },
        { opacity: 0.9, transform: "scaleX(1)", offset: 0.35 },
        { opacity: 0, transform: "scaleX(.5)" },
      ],
      {
        duration: RISE_MS + 260,
        delay: RISE_DELAY_MS - 60,
        easing: "ease-out",
        fill: "backwards",
      },
    ),
  ];
  if (img)
    animations.push(
      img.animate(
        [
          { translate: "0 24px", scale: ".6", opacity: 0 },
          { translate: "0 -30px", scale: "1.35", opacity: 1, offset: 0.5 },
          {
            translate: "0 -30px",
            scale: "1.35",
            opacity: 1,
            offset: 0.68,
            easing: "ease-in",
          },
          { translate: "0 0", scale: "1", opacity: 1 },
        ],
        {
          duration: RISE_MS,
          delay: RISE_DELAY_MS,
          easing: "ease-out",
          fill: "backwards",
        },
      ),
    );
  return animations;
}
