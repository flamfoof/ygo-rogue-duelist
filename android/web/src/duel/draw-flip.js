// Your own draw (user, 2026-12-29): each drawn card leaves the Deck face-down and turns over on its way to the hand.
// Imported by mobile.js.
import { overlay } from "./duel-motion.js";
import { pageRect } from "../ui/ui-zoom.js";
const DRAW_FLIP_MS = 340;
const STAGGER_MS = 70;
// A larger draw shows this many cards; the hand still gains all of them.
const MOST_CARDS = 5;
const CARD_ASPECT = 0.685;
const LIFT_PX = 60;
// Flies one card per picture in `faces` from the Deck to the end of the hand row. Returns the animations and remove(),
// which the caller runs once the hand shows the cards.
export function drawFlip(deck, hand, { faces, back }) {
  const from = pageRect(deck),
    row = pageRect(hand),
    last = hand.lastElementChild && pageRect(hand.lastElementChild),
    height = last?.height || Math.min(row.height, from.height * 1.4),
    width = height * CARD_ASPECT;
  const middle = last ? last.left + last.width : row.left + row.width / 2,
    top = last ? last.top : row.top,
    startX = from.left + from.width / 2 - middle,
    startY = from.top + from.height / 2 - top - height / 2,
    startScale = from.height / height;
  const cards = [];
  const animations = faces.slice(0, MOST_CARDS).map((face, index) => {
    const card = overlay(
      { left: middle - width / 2, top, width, height },
      "draw-flip",
      "<i></i><i></i>",
    );
    card.children[0].style.backgroundImage = `url("${back}")`;
    card.children[1].style.backgroundImage = `url("${face}")`;
    const move = (x, y, scale, turn) =>
      `perspective(900px) translate(${x}px,${y}px) scale(${scale}) rotateY(${turn}deg)`;
    cards.push(card);
    return card.animate(
      [
        { transform: move(startX, startY, startScale, 0), easing: "ease-in" },
        {
          transform: move(startX * 0.45, startY * 0.5 - LIFT_PX, 1.12, 90),
          offset: 0.5,
          easing: "ease-out",
        },
        { transform: move(0, 0, 1, 180) },
      ],
      {
        duration: DRAW_FLIP_MS,
        delay: index * STAGGER_MS,
        fill: "both",
      },
    );
  });
  return { animations, remove: () => cards.forEach((card) => card.remove()) };
}
