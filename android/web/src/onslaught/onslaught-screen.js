// Small pieces the screens between three-player games share: the rewards screen (onslaught-rewards.js) and the shop
// (onslaught-shop.js).
import { clockText } from "../collector/collector-clock.js";
import { relicArtwork, relicImage } from "../cosmetics/ui-art.js";
import { RANDOM_PACK, RANDOM_PACK_TEXT } from "../cards/random-cards.js";
import { packSummary } from "../packs/experience-ui.js";
import { esc } from "../survey/survey-common.js";

const LOW_TIME = 10000;

// A player's seat label: P1, P2 or P3 in their color.
export const seatBadge = (seat) =>
  `<span class="seat-badge p${seat + 1}">P${seat + 1}</span>`;

export const coins = (amount) =>
  `<img class="price-coin" src="assets/ui/coins.png" alt=""><strong>${amount}</strong>`;

// Name, description and picture markup of a card, relic or pack on offer.
export function offerDetails(ui, kind, value) {
  const { content } = ui;
  if (kind === "card") {
    const card = ui.cardById(value);
    return {
      name: card?.name || "",
      text: card?.desc || "",
      art: `<img src="${ui.image(value)}" alt="">`,
    };
  }
  if (kind === "relic") {
    const [name = value, , text = ""] = content.artifacts[value] || [];
    const art = relicArtwork(relicImage(content.artifactInfo[value]?.art));
    return { name, text, art };
  }
  const random = value === RANDOM_PACK.id;
  const pack = random
    ? RANDOM_PACK
    : content.packs.find(({ id }) => id === value);
  return {
    name: pack?.name || value,
    text: random ? RANDOM_PACK_TEXT : packSummary(content, value),
    art: `<img src="assets/packs/${esc(value)}.jpg" alt="">`,
  };
}

// Writes the time left into the screen's [data-screen-clock] (DraftUI.drawDeckClock).
export function drawScreenClock(root, left) {
  const clock = root.querySelector("[data-screen-clock]");
  if (!clock) return;
  clock.textContent = clockText(left);
  clock.classList.toggle("low", left <= LOW_TIME);
}

// Redraws with `draw` and puts the rows and panels marked data-keep-scroll back where they were.
export function keepScroll(root, draw) {
  const rows = () => [...root.querySelectorAll("[data-keep-scroll]")];
  const places = new Map(
    rows().map((row) => [
      row.dataset.keepScroll,
      { left: row.scrollLeft, top: row.scrollTop },
    ]),
  );
  draw();
  for (const row of rows()) {
    const place = places.get(row.dataset.keepScroll);
    if (place) row.scrollTo({ ...place, behavior: "instant" });
  }
}

// Shows what an offer does in the screen's [data-offer-detail]: the one under the pointer or in focus, at first
// `start`. Holding an offer opens its full window (DraftUI.installHold). Call after each draw.
export function wireOfferDetail(ui, start) {
  const detail = ui.root.querySelector("[data-offer-detail]");
  if (!detail) return;
  const show = (offer) => {
    if (!offer) return;
    const { kind, draftInspect } = offer.dataset;
    const value = kind === "card" ? Number(draftInspect) : draftInspect;
    const { name, text } = offerDetails(ui, kind, value);
    detail.innerHTML = `<b>${esc(name)}</b> ${esc(text)}`;
  };
  const screen = ui.root.querySelector(".collector-content");
  for (const type of ["pointerover", "focusin"])
    screen.addEventListener(type, (event) =>
      show(event.target.closest?.("[data-draft-inspect]")),
    );
  show(start);
}
