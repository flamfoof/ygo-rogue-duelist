// Deep Dive, the minigame that reveals the 150K player Christmas poll (user, 2027-01-02). Seven questions: the player
// types an answer, and the fewer votes it got, the deeper Mako dives and the more cards he finds on the way. Nothing is
// suggested while typing; spelling is fixed when the answer is sent. There is one playthrough: every step is saved, the
// clock is real time, and looking at the results first uses it up. The cards are only for show and never enter the
// Collection. Loaded when opened from survey-150k-results.js; the results page (survey-150k-board.js) shares its window.
// Low-end phones: one screen in the page at a time; only transform and opacity animate.
import { t } from "../core/i18n.js";
import { assetURL } from "../core/startup-assets.js";
import { copyRunCard, saveRunCard } from "../campaign/run-card.js";
import { esc, read, write } from "./survey-common.js";
import {
  answerPicture,
  diveAnswers,
  loadVotes,
  preloadPicture,
} from "./survey-150k-data.js";
import { num, percent, voteCount } from "./survey-150k-format.js";
import { resultsMarkup, wireResults } from "./survey-150k-board.js";
import { DIVE_SAVE, DIVER } from "./survey-150k-results.js";
import { drawDiveImage } from "./deep-dive-image.js";
import { findAnswer } from "./deep-dive-match.js";

const SECONDS = 20;
// The time left turns red below this.
const SHORT_TIME_MS = 5000;
// Metres of the most and the least voted answer, and pixels per metre.
const SHALLOW = 100,
  DEEP = 1000,
  METRE = 3;
// Where the cards float: [metres, rarity (0 Common to 4 Secret Rare)].
const LOOT = [
  [100, 0],
  [250, 0],
  [400, 1],
  [550, 2],
  [700, 3],
  [850, 3],
  [1000, 4],
  [1000, 4],
  [1000, 3],
];
const RARITIES = [
  ["Common"],
  ["Rare"],
  ["Super Rare"],
  ["Ultra Rare"],
  ["Secret Rare", "Ultimate Rare"],
];
// The name of the water down to each depth.
const ZONES = [
  [250, "Shallows"],
  [500, "Open sea"],
  [750, "Twilight zone"],
  [999, "Abyss"],
  [DEEP, "Sea floor"],
];
const QUESTIONS = [
  ["fav_character", "Name a character you can play as"],
  ["fav_opponent", "Name an opponent"],
  ["fav_relic", "Name a normal relic"],
  ["fav_pack", "Name a booster pack"],
  ["fav_shadow_relic", "Name a shadow relic"],
  ["fav_curse", "Name a curse"],
  ["fav_fused_relic", "Name a fused relic"],
];
// The card art that swims by, and the monster on the sea floor.
const FISH = [
  23771716, 28593363, 53713014, 91782219, 13429800, 14851496, 77456781,
  62337487, 37721209, 76634149,
];
const FIRST_FISH = 110,
  FISH_EVERY = 88;
const BOSS = "assets/cutins/monsters/10485110.webp";
const CARD_BACK = "assets/card-back.jpg";
// Long enough to see the cards turn over before the picture takes their place.
const FLIP_MS = 1100;
const IMAGE_NAME = "deep-dive";

// game: what survey-150k-results.js passes (dialog, content, modal, volume). root: the window's element.
// answers: per question, the accepted answers with the most voted first.
let game = null,
  root = null,
  bound = false,
  css = null,
  answers = [];
// The playthrough, as saved: { step, ends, dives: [{ depth, answer }], won: [{ id, rarity }], skipped, revealed, finished }.
// ends: when the open question's time is up. answer: an English name, or null when the time ran out.
let state = null;
// depthNow: the bell's depth. bellAt: how far down the window it hangs (0-1). moveRun: a newer move stops the older one.
let depthNow = 0,
  bellAt = 0.5,
  moveRun = 0,
  clock = 0;

const $ = (query) => root.querySelector(query);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// A phone held sideways.
const isLow = () => root.clientHeight < 480;
const save = () => write(DIVE_SAVE, state);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const totalDepth = () => state.dives.reduce((sum, dive) => sum + dive.depth, 0);

// Few votes lie deep. Logarithmic, because the favourites have a hundred times the votes of most answers.
export function depthOf(votes, most, least) {
  const top = Math.log1p(most),
    bottom = Math.log1p(least);
  return Math.round(
    SHALLOW + ((DEEP - SHALLOW) * (top - Math.log1p(votes))) / (top - bottom),
  );
}

// ---- Sound: a few synthesized blips at the game's effects volume ----
let audio = null;
function blip(from, to, length, gain = 0.08, type = "sine") {
  const volume = gain * game.volume();
  if (!volume) return;
  try {
    audio ??= new AudioContext();
  } catch {
    return;
  }
  const oscillator = audio.createOscillator(),
    fade = audio.createGain(),
    at = audio.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
  fade.gain.setValueAtTime(volume, at);
  fade.gain.exponentialRampToValueAtTime(0.0001, at + length);
  oscillator.connect(fade).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

// ---- The window ----
function loadCSS() {
  css ??= new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "deep-dive.css";
    link.onload = link.onerror = resolve;
    document.head.append(link);
  });
  return css;
}
// screen: "play" (or continue), or "results".
export async function openDeepDive(screen, context) {
  game = context;
  const [votes] = await Promise.all([loadVotes(), loadCSS()]);
  answers = QUESTIONS.map(([question]) => diveAnswers(game.content, question));
  state = read(DIVE_SAVE) || { step: 0, ends: 0, dives: [], won: [] };
  game.dialog(
    "",
    `<div class="dive"><div class="dive-sea" aria-hidden="true"><div class="dive-world"></div><div class="dive-bell"><i></i><img src="${esc(assetURL(DIVER))}" alt=""><b></b></div></div><div class="dive-hud" hidden><div><small>Question</small><strong class="dive-count"></strong></div><div><small>Depth</small><strong class="dive-depth"></strong></div><div class="dive-cards"><small>Cards</small><strong class="dive-won"></strong></div></div><div class="dive-panel"></div></div>`,
  );
  const { modal } = game;
  // It may take the place of the patch notes window.
  modal.classList.remove("patch-notes-modal");
  modal.classList.add("dive-modal");
  root = modal.querySelector(".dive");
  root.votes = votes;
  if (!bound) {
    bound = true;
    modal.addEventListener("close", onClose);
    addEventListener("resize", () => root?.isConnected && place(depthNow));
  }
  root.addEventListener("click", onClick);
  buildSea();
  const over = state.skipped || state.finished;
  if (screen !== "results") resume();
  else if (over) showResults();
  else askSkip();
}
function onClose() {
  if (!game.modal.classList.contains("dive-modal")) return;
  game.modal.classList.remove("dive-modal");
  clearInterval(clock);
  moveRun++;
}
// Takes up the playthrough where it was left.
function resume() {
  if (state.skipped) return showResults();
  if (state.step >= QUESTIONS.length) return showCards();
  if (!state.dives.length && !state.ends) return showStart();
  if (!state.dives[state.step]) return ask();
  place(state.dives[state.step].depth);
  return showLanding();
}
// Puts a screen in the panel. where: "top", "low", "full" or "results" (deep-dive.scss).
function show(where, html) {
  const panel = $(".dive-panel"),
    playing = where === "top" || where === "low";
  clearInterval(clock);
  panel.className = `dive-panel ${where}`;
  panel.innerHTML = html;
  panel.scrollTop = 0;
  $(".dive-hud").hidden = !playing;
  $(".dive-count").textContent = `${state.step + 1} / ${QUESTIONS.length}`;
  $(".dive-won").textContent = state.won.length;
}
const ACTIONS = {
  start: ask,
  next: nextQuestion,
  skip: askSkip,
  "skip-yes": () => {
    state.skipped = true;
    save();
    showResults();
  },
  back: resume,
  flip: revealCards,
  cards: showCards,
  results: showResults,
  copy: () => passOn(copyRunCard),
  save: () => passOn(saveRunCard),
};
function onClick(event) {
  const button = event.target.closest("[data-dive]");
  if (!button) return;
  button.disabled = true;
  void Promise.resolve(ACTIONS[button.dataset.dive]()).finally(
    () => (button.disabled = false),
  );
}

// ---- The sea ----
function buildSea() {
  const bottom = DEEP * METRE;
  const marks = [250, 500, 750, DEEP].map(
    (metres) =>
      `<div class="dive-mark" style="top:${metres * METRE}px"><span>${num(metres)} m</span></div>`,
  );
  const fish = FISH.map(
    (id, index) =>
      `<div class="dive-fish" style="top:${(FIRST_FISH + index * FISH_EVERY) * METRE}px;${index % 2 ? "right" : "left"}:${6 + ((index * 7) % 12)}%;animation-delay:-${index * 1.7}s;background-image:url('${esc(assetURL(`assets/cards/${id}.jpg`))}')"></div>`,
  );
  const loot = LOOT.map(
    (_, index) =>
      `<img class="dive-loot" data-loot="${index}" src="${esc(assetURL(CARD_BACK))}" alt="" style="${lootPlace(index)}">`,
  );
  $(".dive-world").innerHTML =
    `<div class="dive-sky"></div><div class="dive-water" style="height:${bottom + 260}px"></div><div class="dive-surface"></div>${marks.join("")}${fish.join("")}<div class="dive-floor" style="top:${bottom + 250}px"></div><img class="dive-boss" src="${esc(assetURL(BOSS))}" alt="" style="top:${bottom + 30}px">${loot.join("")}`;
}
// The three cards on the sea floor lie side by side; the others float in the middle.
function lootPlace(index) {
  const [metres] = LOOT[index],
    onFloor = metres === DEEP;
  const first = LOOT.findIndex(([depth]) => depth === DEEP);
  return `top:${metres * METRE + (onFloor ? 62 : 16)}px;margin-left:${onFloor ? -82 + (index - first) * 60 : -22}px`;
}
function place(metres) {
  depthNow = metres;
  const y = Math.round(root.clientHeight * bellAt - metres * METRE);
  $(".dive-world").style.transform = `translate3d(0,${y}px,0)`;
  $(".dive-depth").textContent = `${num(Math.round(metres))} m`;
}
// The bell hangs in the free part of the window: under the question while typing, above the result afterwards.
function hang(spot) {
  bellAt = spot;
  $(".dive-bell").style.top = `${spot * 100}%`;
  place(depthNow);
}
// Moves the bell in `length` ms. Returns false if another move or closing the window cut it short.
function move(to, length, onStep) {
  const mine = ++moveRun,
    from = depthNow,
    start = performance.now();
  return new Promise((done) => {
    const tick = (now) => {
      if (mine !== moveRun || !root.isConnected) return done(false);
      const time = calm() ? 1 : Math.min(1, (now - start) / length),
        eased = time < 0.5 ? 2 * time * time : 1 - (2 - 2 * time) ** 2 / 2;
      place(from + (to - from) * eased);
      onStep?.(depthNow);
      if (time < 1) requestAnimationFrame(tick);
      else done(true);
    };
    requestAnimationFrame(tick);
  });
}
function addBubble() {
  const bubble = document.createElement("i"),
    size = 6 + Math.random() * 14;
  bubble.className = "dive-bubble";
  bubble.style.cssText = `width:${size}px;height:${size}px;top:${bellAt * 100}%;--x:${Math.random() * 120 - 60}px`;
  bubble.addEventListener("animationend", () => bubble.remove());
  $(".dive-sea").append(bubble);
}

// ---- Playing ----
const SKIP_BUTTON =
  '<button class="dive-plain" data-dive="skip">Skip to results</button>';
function showStart() {
  hang(0.62);
  place(0);
  show(
    "full",
    `<div class="dive-box"><h1>Deep Dive</h1><p>Type an answer that few players voted for. The fewer votes it got, the deeper you dive.</p><ul><li>${esc(t(`You have ${SECONDS} seconds for each question.`))}</li><li>Cards float on the way down. The deeper you get, the more you find, and the rarer they are.</li><li>Small spelling mistakes are fixed when you press Enter.</li><li>You can play only once, and the clock keeps running if you leave.</li></ul><div class="dive-row"><button class="dive-go" data-dive="start">Start diving</button>${SKIP_BUTTON}</div></div>`,
  );
}
function ask() {
  buildSea();
  hang(isLow() ? 0.84 : 0.66);
  place(0);
  show(
    "top",
    `<form class="dive-box" autocomplete="off"><h2>${QUESTIONS[state.step][1]}</h2><div class="dive-soft">Pick one that few players chose as their favourite.</div><div class="dive-type"><input dir="auto" maxlength="80" aria-label="Your answer" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button class="dive-go">Dive</button></div><div class="dive-time"><i></i></div><div class="dive-note" role="status"></div></form>`,
  );
  const form = $("form"),
    input = $("input");
  form.onsubmit = (event) => {
    event.preventDefault();
    send(input);
  };
  // Typed, not looked up.
  input.onpaste = input.ondrop = (event) => event.preventDefault();
  // Enter that picks a word in a Japanese, Chinese or Korean keyboard does not send the answer.
  input.onkeydown = (event) => {
    if (event.key === "Enter" && (event.isComposing || event.keyCode === 229))
      event.preventDefault();
  };
  input.focus({ preventScroll: true });
  // After a reload the old clock still counts.
  state.ends ||= Date.now() + SECONDS * 1000;
  save();
  clock = setInterval(tickClock, 100);
  tickClock();
}
function tickClock() {
  const left = Math.max(0, state.ends - Date.now()),
    bar = $(".dive-time");
  if (!bar) return clearInterval(clock);
  bar.firstChild.style.transform = `scaleX(${left / SECONDS / 1000})`;
  bar.classList.toggle("short", left < SHORT_TIME_MS);
  if (left) return;
  state.dives[state.step] = { depth: 0, answer: null };
  save();
  showLanding();
}
function send(input) {
  const typed = input.value.trim();
  if (!typed) return;
  const found = findAnswer(typed, answers[state.step], t);
  if (found) {
    input.blur();
    void dive(found.answer, found.corrected ? typed : "");
    return;
  }
  $(".dive-note").textContent = "That isn't one of the answers. Try again!";
  input.classList.remove("shake");
  void input.offsetWidth; // restarts the shake
  input.classList.add("shake");
  blip(190, 120, 0.18, 0.06, "square");
  input.select();
}
// typed: what the player wrote when its spelling was fixed, else "".
async function dive(answer, typed) {
  const list = answers[state.step],
    target = depthOf(answer.votes, list[0].votes, list.at(-1).votes);
  const before = state.won.length;
  const reached = LOOT.map(([metres, rarity], index) => ({
    metres,
    rarity,
    index,
  })).filter(({ metres }) => metres <= target);
  state.dives[state.step] = { depth: target, answer: answer.name };
  preloadPicture(QUESTIONS[state.step][0], answer.name);
  for (const { rarity } of reached)
    state.won.push({ id: rollCard(rarity), rarity });
  save();
  show(
    "top",
    `<div class="dive-box"><h2 dir="auto">${esc(t(answer.name))}</h2>${typed ? `<div class="dive-soft"><span>You typed:</span> <bdi data-no-i18n>${esc(typed)}</bdi></div>` : ""}</div>`,
  );
  $(".dive-won").textContent = before;
  hang(0.56);
  blip(320, 90, 0.5, 0.12);
  $(".dive-bell").classList.add("sinking");
  let taken = before,
    lastBubble = 0;
  const arrived = await move(target, 900 + target * 3.1, (metres) => {
    while (reached.length && metres >= reached[0].metres - 1)
      takeCard(reached.shift(), ++taken);
    if (metres - lastBubble > 22 && !calm()) {
      lastBubble = metres;
      addBubble();
    }
  });
  if (!arrived) return;
  $(".dive-bell").classList.remove("sinking");
  blip(120, 60, 0.35, 0.14);
  if (!calm()) await pause(450);
  if (root.isConnected && state.dives.length === state.step + 1) showLanding();
}
// A card of this rarity the player has not found yet.
function rollCard(rarity) {
  const pool = game.content.cards.filter((card) =>
    card.sets?.some((set) => RARITIES[rarity].includes(set.rarity)),
  );
  const fresh = pool.filter(
    ({ id }) => !state.won.some((won) => won.id === id),
  );
  const row = fresh.length ? fresh : pool;
  return row[Math.floor(Math.random() * row.length)].id;
}
function takeCard({ rarity, index }, count) {
  $(`[data-loot="${index}"]`)?.classList.add("took");
  $(".dive-won").textContent = count;
  blip(520 + rarity * 130, 900 + rarity * 200, 0.16, 0.07, "triangle");
}
// What the answer was worth, its votes, and the most and least picked ones.
function showLanding() {
  const [question] = QUESTIONS[state.step],
    list = answers[state.step],
    { answer, depth } = state.dives[state.step],
    last = state.step + 1 === QUESTIONS.length;
  const extreme = (title, { name, votes }) =>
    `<div><small>${title}</small><span dir="auto">${esc(t(name))}</span><span>${esc(voteCount(votes))}</span></div>`;
  show(
    "low",
    `<div class="dive-box">${answer ? foundMarkup(question, answer, depth) : '<h2>Time\'s up</h2><p class="dive-soft">No dive this time.</p>'}<div class="dive-ends">${extreme("Most picked", list[0])}${extreme("On the sea floor", list.at(-1))}</div><div class="dive-row"><button class="dive-go" data-dive="next">${last ? "See my cards" : "Next question"}</button>${last ? "" : SKIP_BUTTON}</div></div>`,
  );
  if (answer) hang(isLow() ? 0.22 : 0.34);
  // The Enter that sent the answer must not also skip its result.
  setTimeout(
    () => $('[data-dive="next"]')?.focus({ preventScroll: true }),
    500,
  );
}
function foundMarkup(question, name, depth) {
  const votes =
    answers[state.step].find((answer) => answer.name === name)?.votes || 0;
  const share = percent(votes, root.votes.questions[question].answered);
  const zone = ZONES.find(([metres]) => depth <= metres)[1];
  return `<div class="dive-found">${answerPicture(question, name)}<div><h2 dir="auto">${esc(t(name))}</h2><strong><span>${num(depth)} m</span> · <span>${zone}</span></strong><div class="dive-soft">${votes ? esc(`${voteCount(votes)} (${share || "<0.1"}%)`) : "Nobody picked this one!"}</div></div></div>`;
}
async function nextQuestion() {
  state.step++;
  state.ends = 0;
  state.finished = state.step >= QUESTIONS.length;
  save();
  $(".dive-panel").innerHTML = "";
  if (!(await move(0, 250 + depthNow * 0.7))) return;
  if (state.finished) showCards();
  else ask();
}
// The results give every answer away, so whoever looks first can't play afterwards.
function askSkip() {
  const started = state.dives.length > 0;
  show(
    "full",
    `<div class="dive-box"><h2>Skip to the results?</h2><p>The results show every answer, so you can't play the minigame after seeing them.</p><div class="dive-row"><button class="dive-go" data-dive="back">${started ? "Keep diving" : "Play the minigame"}</button><button class="dive-plain" data-dive="skip-yes">See results</button></div></div>`,
  );
}

// ---- The end: the cards face down, then the picture of them that can be copied ----
let image = null;
function showCards() {
  state.won.sort((a, b) => b.rarity - a.rarity);
  image = drawDiveImage({
    depths: state.dives.map(({ depth }) => depth),
    deepest: DEEP,
    won: state.won,
    diver: DIVER,
    boss: BOSS,
  });
  const face = ({ id, rarity }) =>
    `<div class="dive-card r${rarity}"><span><img src="${esc(assetURL(CARD_BACK))}" alt=""><img src="${esc(assetURL(`assets/cards-thumb/${id}.jpg`))}" alt=""></span></div>`;
  show(
    "full",
    `<div class="dive-box"><div class="dive-finish"><h1>${num(totalDepth())} m</h1><p>${esc(t(`Your seven dives together, out of ${num(DEEP * QUESTIONS.length)} m.`))} <span>${esc(t(`Cards found: ${state.won.length}`))}</span></p><div class="dive-row"><button class="dive-go" data-dive="flip">Reveal my cards</button></div><div class="dive-pull">${state.won.map(face).join("")}</div></div><div class="dive-row end"><button class="dive-go" data-dive="results">See results</button></div></div>`,
  );
  if (state.revealed || !state.won.length) return showImage();
}
async function revealCards() {
  state.revealed = true;
  save();
  blip(500, 1100, 0.5, 0.07, "triangle");
  for (const card of root.querySelectorAll(".dive-card"))
    card.classList.add("on");
  if (!calm()) await pause(FLIP_MS);
  await showImage();
}
async function showImage() {
  const finish = $(".dive-finish"),
    canvas = await image;
  if (!finish?.isConnected) return;
  finish.innerHTML =
    '<div class="dive-row middle"><button class="dive-go" data-dive="copy">Copy image</button><button class="dive-go" data-dive="save">Save image</button></div><div class="dive-note middle" role="status"></div>';
  canvas.className = "dive-image";
  finish.prepend(canvas);
}
// Copies or saves the picture with the run card's helpers, which know every platform, and says how it went.
async function passOn(helper) {
  const note = $(".dive-note");
  try {
    note.textContent = await helper(await image, IMAGE_NAME);
  } catch (error) {
    console.error(error);
    note.textContent = "Could not prepare the image. Try again.";
  }
}

function showResults() {
  const depth = state.skipped ? null : totalDepth();
  show("results", resultsMarkup(root.votes, game.content, depth));
  wireResults($(".dive-panel"));
}
