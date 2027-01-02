// The world map of the 150K poll's results: countries coloured by their share of players, with a tip on hover or tap, and
// zoom and pan. The player's own position is never used; the numbers are the poll's totals.
import { t, currentLanguage } from "../core/i18n.js";
import { countryName, esc } from "./survey-common.js";
import { loadWorldMap } from "./survey-150k-data.js";
import { num, percent } from "./survey-150k-format.js";

const RAMP = [
  [105, 195, 255],
  [40, 130, 235],
  [16, 76, 160],
  [8, 48, 107],
];
function placeColor(share) {
  if (!(share > 0)) return "rgb(255,255,255)";
  const k = Math.sqrt(Math.min(1, share / 25)) * (RAMP.length - 1),
    i = Math.min(RAMP.length - 2, Math.floor(k)),
    f = k - i;
  return `rgb(${RAMP[i].map((a, j) => Math.round(a + (RAMP[i + 1][j] - a) * f)).join(",")})`;
}
export const RAMP_CSS = `linear-gradient(90deg,${RAMP.map((c) => `rgb(${c})`).join(",")})`;
function placeInfo(p, code) {
  const n = new Map(p.top).get(code);
  if (n)
    return {
      n,
      share: (n * 100) / p.answered,
      text: t(`${num(n)} players (${percent(n, p.answered)}%)`),
    };
  if (p.few.includes(code))
    return { n: 0, share: 100 / p.answered, text: t("1 player") };
  return { n: 0, share: 0, text: t("No players") };
}
// Draws the map into the results page; without the map file the page keeps its country list.
export async function drawMap(root, places) {
  const box = root.querySelector(".svr-map");
  if (!box) return;
  let m;
  try {
    m = await loadWorldMap();
  } catch {
    box.closest(".svr-map-box")?.remove();
    return;
  }
  if (!box.isConnected) return;
  const shape = ([code, d]) =>
    `<path d="${d}" data-c="${code}" fill="${code ? placeColor(placeInfo(places, code).share) : "#ffffff"}"/>`;
  const dot = ([code, x, y]) =>
    `<circle cx="${x}" cy="${y}" r="3.2" data-c="${code}" fill="${placeColor(placeInfo(places, code).share)}"/>`;
  box.style.aspectRatio = `${m.w}/${m.h}`;
  box.innerHTML = `<svg viewBox="0 0 ${m.w} ${m.h}" role="img" aria-hidden="true"><g class="svr-lands">${m.paths.map(shape).join("")}</g><g class="svr-dots">${m.dots.map(dot).join("")}</g></svg>`;
  const svg = box.firstElementChild,
    tip = root.querySelector(".svr-map-tip"),
    dots = [...svg.querySelectorAll("circle")];
  let pinned = null,
    current = null;
  const showTip = (el, e) => {
    const code = el?.dataset.c;
    if (current && current !== el) current.classList.remove("on");
    if (!code) {
      current = null;
      tip.hidden = true;
      return;
    }
    if (el !== current) {
      current = el;
      el.classList.add("on");
      if (el.tagName === "path") el.parentNode.append(el);
      const info = placeInfo(places, code);
      tip.innerHTML = `<b>${esc(countryName(code, currentLanguage()))}</b><span>${esc(info.text)}</span>`;
      tip.hidden = false;
    }
    const r = box.parentElement.getBoundingClientRect(),
      w = tip.offsetWidth,
      h = tip.offsetHeight,
      er = el.getBoundingClientRect();
    const x = e ? e.clientX - r.left : er.left + er.width / 2 - r.left,
      y = e ? e.clientY - r.top : er.top + er.height / 2 - r.top;
    tip.style.left = Math.max(4, Math.min(r.width - w - 4, x + 12)) + "px";
    tip.style.top = Math.max(4, y - h - 10) + "px";
  };
  // Zoom and pan by moving the viewBox: mouse wheel, pinch, drag, and the + / − / reset buttons. Up to 12×.
  const W = m.w,
    H = m.h,
    MAX = 12,
    view = { x: 0, y: 0, w: W, h: H };
  let frame = 0;
  const apply = () => {
    frame = 0;
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
    const r = ((3.2 * view.w) / W).toFixed(2);
    for (const c of dots) c.setAttribute("r", r);
    const zoomed = view.w < W - 0.5;
    svg.style.touchAction = zoomed ? "none" : "pan-y";
    box.classList.toggle("zoomed", zoomed);
  };
  const clamp = () => {
    view.w = Math.max(W / MAX, Math.min(W, view.w));
    view.h = (view.w * H) / W;
    view.x = Math.max(0, Math.min(W - view.w, view.x));
    view.y = Math.max(0, Math.min(H - view.h, view.y));
  };
  const schedule = () => {
    clamp();
    frame ||= requestAnimationFrame(apply);
  };
  const point = (cx, cy) => {
    const r = svg.getBoundingClientRect();
    return [(cx - r.left) / r.width, (cy - r.top) / r.height];
  };
  const zoomAt = (factor, fx = 0.5, fy = 0.5) => {
    const nw = Math.max(W / MAX, Math.min(W, view.w / factor)),
      nh = (nw * H) / W;
    view.x += (view.w - nw) * fx;
    view.y += (view.h - nh) * fy;
    view.w = nw;
    schedule();
  };
  svg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const [fx, fy] = point(e.clientX, e.clientY);
      zoomAt(
        Math.pow(1.0015, -e.deltaY * (e.deltaMode === 1 ? 33 : 1)),
        fx,
        fy,
      );
    },
    { passive: false },
  );
  const touches = new Map();
  let drag = null,
    moved = false,
    pinch = null;
  svg.addEventListener("pointerdown", (e) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (touches.size === 2) {
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: view.w };
      drag = null;
    } else if (touches.size === 1)
      drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  });
  svg.addEventListener("pointermove", (e) => {
    const p = touches.get(e.pointerId);
    if (p) {
      p.x = e.clientX;
      p.y = e.clientY;
      const r = svg.getBoundingClientRect();
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()],
          [fx, fy] = point((a.x + b.x) / 2, (a.y + b.y) / 2),
          target =
            (pinch.w * pinch.d) / (Math.hypot(a.x - b.x, a.y - b.y) || 1);
        moved = true;
        zoomAt(view.w / target, fx, fy);
        return;
      }
      if (
        drag &&
        (moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) &&
        view.w < W - 0.5
      ) {
        if (!moved) {
          moved = true;
          svg.setPointerCapture?.(e.pointerId);
          showTip(null);
          pinned = null;
        }
        view.x = drag.vx - ((e.clientX - drag.x) * view.w) / r.width;
        view.y = drag.vy - ((e.clientY - drag.y) * view.h) / r.height;
        schedule();
        return;
      }
    }
    if (e.pointerType === "mouse" && !pinned && !moved)
      showTip(e.target.closest("[data-c]"), e);
  });
  const lift = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (!touches.size) drag = null;
  };
  svg.addEventListener("pointerup", lift);
  svg.addEventListener("pointercancel", lift);
  svg.addEventListener("pointerleave", () => {
    if (!pinned && !touches.size) showTip(null);
  });
  // A tap (or click) keeps the country shown until another one, or the sea, is tapped. A drag is not a tap.
  svg.addEventListener("click", (e) => {
    if (moved) {
      moved = false;
      return;
    }
    const el = e.target.closest("[data-c]");
    pinned = el?.dataset.c ? el : null;
    showTip(pinned, e);
  });
  box.parentElement
    .querySelector(".svr-zoom")
    ?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-zoom]");
      if (!b) return;
      const z = b.dataset.zoom;
      if (z === "reset") {
        view.x = view.y = 0;
        view.w = W;
        schedule();
      } else zoomAt(z === "in" ? 1.6 : 1 / 1.6);
    });
  const list = root.querySelector(".svr-place-list");
  list?.addEventListener("pointerover", (e) => {
    const row = e.target.closest("[data-c]");
    if (!row || pinned) return;
    const el = svg.querySelector(`[data-c="${row.dataset.c}"]`);
    if (el) showTip(el);
  });
  list?.addEventListener("pointerleave", () => {
    if (!pinned) showTip(null);
  });
  apply();
}
