// Skipped by a click or tap on the field (WhiteTetsu, Discord 2026-12-30).
// Full-screen "legendary summon" effect for big monsters (imported by mobile.js): the monster's art fades in over the field
// with a colour glow, its name is spoken and a theme plays. A monster with an official cut-out picture (cut-in-art.js)
// bursts in over a slanted band of its colour instead of showing its card art (user, 2026-12-29).
import { monsterCutOut } from "./cut-in-art.js";
import { legacyAnimations, newEffectsOn, wallMs } from "./duel-motion.js";
// Card id -> {name, color, hearts?}: the monsters that get the effect, their glow colour, and hearts floating up for Dark Magician Girl.
export const legendarySummons = {
  77585513: { name: "Jinzo", color: "#d85bff" },
  38033121: { name: "Dark Magician Girl", color: "#ff72c2", hearts: true },
  10000000: { name: "Obelisk the Tormentor", color: "#499eff" },
  10000020: { name: "Slifer the Sky Dragon", color: "#ff493e" },
  10000010: { name: "The Winged Dragon of Ra", color: "#ffd65b" },
  23995346: { name: "Blue-Eyes Ultimate Dragon", color: "#a99aff" },
  53347303: { name: "Blue-Eyes Shining Dragon", color: "#8aeaff" },
  82301904: {
    name: "Chaos Emperor Dragon - Envoy of the End",
    color: "#bf66ff",
  },
  72989439: {
    name: "Black Luster Soldier - Envoy of the Beginning",
    color: "#ffe59b",
  },
  62873545: { name: "Dragon Master Knight", color: "#86cfff" },
  99267150: { name: "Five-Headed Dragon", color: "#f28b55" },
  25833572: { name: "Gate Guardian", color: "#6feda7" },
  75347539: { name: "Valkyrion the Magna Warrior", color: "#77bfee" },
  98502113: { name: "Dark Paladin", color: "#bf86ff" },
  48579379: { name: "Perfectly Ultimate Great Moth", color: "#b5ed77" },
  27134689: { name: "Master of Oz", color: "#e5aa65" },
  12600382: { name: "Exodia Necross", color: "#d69c48" },
  31829185: { name: "Dark Necrofear", color: "#87d7c9" },
  48948935: { name: "Masked Beast Des Gardius", color: "#cf81ec" },
  85605684: { name: "Berserk Dragon", color: "#f05b45" },
  72443568: { name: "Silent Magician LV8", color: "#b6dfff" },
  87997872: { name: "Theinen the Great Sphinx", color: "#ffca65" },
  89631139: { name: "Blue-Eyes White Dragon", color: "#68d0f3" },
  74677422: { name: "Red-Eyes Black Dragon", color: "#ff5252" },
  46986414: { name: "Dark Magician", color: "#a97bff" },
  98502113: { name: "Dark Paladin", color: "#8f6bff" },
  40737112: { name: "Dark Magician of Chaos", color: "#f3d068" },
  30208479: { name: "Magician of Black Chaos", color: "#f3d068" },
  88619463: { name: "Sorcerer of Dark Magic", color: "#f38b68" },
  53183600: { name: "Blue-Eyes Toon Dragon", color: "#68d0f3" },
  96561011: { name: "Red-Eyes Darkness Dragon", color: "#f36868" },
  11901678: { name: "Black Skull Dragon", color: "#f36868" },
  90660762: { name: "Meteor Black Dragon", color: "#f38b68" },
  64681432: { name: "Gandora the Dragon of Destruction", color: "#f38b68" },
  51402177: { name: "Sphinx Teleia", color: "#f3688b" },
  15013468: { name: "Andro Sphinx", color: "#f3ad68" },
  48229808: { name: "Horus the Black Flame Dragon LV8", color: "#f36868" },
  73879377: { name: "Armed Dragon LV7", color: "#688bf3" },
  19877898: { name: "Ultimate Insect LV7", color: "#f3ad68" },
  94568601: { name: "Tyrant Dragon", color: "#f38b68" },
  61441708: { name: "Sacred Phoenix of Nephthys", color: "#f3f368" },
  76862289: { name: "Yamata Dragon", color: "#68adf3" },
  18891691: { name: "Perfect Machine King", color: "#688bf3" },
  91998119: { name: "XYZ-Dragon Cannon", color: "#f3d068" },
  87751584: { name: "Gatling Dragon", color: "#68adf3" },
  10485110: { name: "Ocean Dragon Lord - Neo-Daedalus", color: "#68adf3" },
  36354007: { name: "Gilford the Lightning", color: "#f38b68" },
  78193831: { name: "Buster Blader", color: "#68adf3" },
  38999506: { name: "Cosmo Queen", color: "#d08bff" },
  66889139: { name: "Gaia the Dragon Champion", color: "#68d0f3" },
  91512835: { name: "Insect Queen", color: "#adf368" },
  49064413: { name: "The Masked Beast", color: "#8b68f3" },
  39674352: { name: "Gogiga Gagagigo", color: "#f38b68" },
  55737443: { name: "Exxod, Master of The Guard", color: "#d9a441" },
  // Every Fusion Monster with 3000 or more ATK has one (user, 2026-11-23); these two were the ones missing.
  6150044: { name: "Arcana Knight Joker", color: "#e8c46a" },
  190000051: { name: "Gate Guardian-F", color: "#6feda7" },
  // Recorded Dec 17 (the user's "monster names" take); The Creator asked for by masterkast39 (Discord, Dec 17).
  61505339: { name: "The Creator", color: "#fff1c4" },
  21208154: { name: "The Wicked Avatar", color: "#9c7bff" },
  57793869: { name: "The Wicked Eraser", color: "#c35cff" },
  62180201: { name: "The Wicked Dreadroot", color: "#ff5a6e" },
  32240937: { name: "Ultimate Obedient Fiend", color: "#ff7a45" },
  190000055: { name: "Moth LV8", color: "#b5ed77" },
  86327225: { name: "Shinato, King of a Higher Plane", color: "#f4e7b0" },
  5405694: { name: "Black Luster Soldier", color: "#8fc8ff" },
  102380: { name: "Lava Golem", color: "#ff6a3d" },
  50705071: { name: "Metalzoa", color: "#a9bfd6" },
  22056710: { name: "Vampire Genesis", color: "#c04bff" },
  54752875: { name: "Twin-Headed Thunder Dragon", color: "#ffd65b" },
  2504891: { name: "Skull Knight", color: "#b07aff" },
  99551425: { name: "Labyrinth Tank", color: "#7fa6d0" },
  41462083: { name: "Thousand Dragon", color: "#e5aa65" },
  // They have an official Master Duel cut-out (user, 2026-12-29: every monster with one gets the cut-in).
  // cutInOnly: they had no effect before, so Legacy Animations shows none.
  9748752: {
    name: "Caius the Shadow Monarch",
    color: "#8b68f3",
    cutInOnly: true,
  },
  13756293: { name: "King Dragun", color: "#7fd6a0", cutInOnly: true },
};
// Each monster's name is spoken as its art fades in. Long names and their echo may outlast the window.
// ms after the start when the monster's name is spoken
const VOICE_AT = 500;
// A small cut-out is drawn at most this many times its own size, so it does not turn blurry on a large screen.
const MAX_UPSCALE = 2.2;
// The click that ends the effect must not also press the card under it: clicks this soon after it are swallowed (ms).
const SWALLOW_CLICK_MS = 400;
// Calls `done` at the first click or tap on the field; returns the function that stops listening.
function onSkip(field, done) {
  const press = (event) => {
    if (event.button) return;
    event.stopPropagation();
    const swallow = (click) => {
      click.stopPropagation();
      click.preventDefault();
    };
    document.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(
      () => document.removeEventListener("click", swallow, { capture: true }),
      SWALLOW_CLICK_MS,
    );
    done();
  };
  field.addEventListener("pointerdown", press, { capture: true });
  return () =>
    field.removeEventListener("pointerdown", press, { capture: true });
}
// The cut-in's parts for a loaded cut-out picture: its band, and the picture sized for the screen.
function cutInParts(cutOut) {
  const band = document.createElement("div");
  band.className = "legendary-summon-band";
  const art = cutOut.cloneNode();
  art.className = "legendary-summon-cutout";
  art.style.maxWidth = cutOut.naturalWidth * MAX_UPSCALE + "px";
  art.style.maxHeight = cutOut.naturalHeight * MAX_UPSCALE + "px";
  return { band, art };
}
// The movement of the cut-in over `span` ms: the band slides across, the monster bursts in over it and leaves towards
// the viewer, the name slams down. One picture and three flat layers, moved with transform and opacity only.
function animateCutIn({ band, art, label, light }, span) {
  const play = (element, frames) =>
    element.animate(frames, {
      duration: span,
      fill: "both",
    });
  // Each part of the movement has its own curve. One curve for the whole span squeezed the entrance into the first moment
  // and stretched the exit over two seconds (user, 2026-12-30).
  const enter = "cubic-bezier(.1,.8,.2,1)",
    leave = "cubic-bezier(.7,0,.9,.5)";
  return [
    play(light, [
      { opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { opacity: 1, offset: 0.88 },
      { opacity: 0 },
    ]),
    play(band, [
      { transform: "rotate(-8deg) translateX(-120%)", easing: enter },
      { transform: "rotate(-8deg) translateX(0)", offset: 0.12 },
      {
        transform: "rotate(-8deg) translateX(3%)",
        offset: 0.86,
        easing: leave,
      },
      { transform: "rotate(-8deg) translateX(120%)" },
    ]),
    play(art, [
      { opacity: 0, transform: "translateX(55%) scale(1.35)" },
      {
        opacity: 0,
        transform: "translateX(55%) scale(1.35)",
        offset: 0.06,
        easing: enter,
      },
      { opacity: 1, transform: "translateX(0) scale(1.03)", offset: 0.2 },
      {
        opacity: 1,
        transform: "translateX(-2.5%) scale(1)",
        offset: 0.85,
        easing: leave,
      },
      { opacity: 0, transform: "translateX(-14%) scale(1.4)" },
    ]),
    play(label, [
      { opacity: 0, transform: "translateX(-60px) scale(1.6)" },
      {
        opacity: 0,
        transform: "translateX(-60px) scale(1.6)",
        offset: 0.14,
        easing: enter,
      },
      { opacity: 1, transform: "none", offset: 0.24 },
      {
        opacity: 1,
        transform: "translateX(12px)",
        offset: 0.85,
        easing: leave,
      },
      { opacity: 0, transform: "translateX(90px)" },
    ]),
  ];
}
// The movement without a cut-out: the card art fades in over a glow of the monster's colour.
function animateCardArt({ art, label, light }, span, reduced) {
  const timing = { duration: span, fill: "both" };
  return [
    light.animate(
      [
        { opacity: 0 },
        { opacity: 0.75, offset: 0.16 },
        { opacity: 0.4, offset: 0.7 },
        { opacity: 0 },
      ],
      timing,
    ),
    art.animate(
      [
        { opacity: 0, transform: reduced ? "none" : "scale(.72)" },
        { opacity: 0, offset: 0.16 },
        { opacity: 1, transform: "scale(1)", offset: 0.32 },
        {
          opacity: 1,
          transform: reduced ? "none" : "scale(1.035)",
          offset: 0.78,
        },
        { opacity: 0, transform: reduced ? "none" : "scale(1.1)" },
      ],
      { ...timing, easing: "ease-out" },
    ),
    label.animate(
      [
        { opacity: 0 },
        { opacity: 0, offset: 0.25 },
        { opacity: 1, offset: 0.36 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0 },
      ],
      timing,
    ),
  ];
}
// Plays the effect over `field` for 3 s of game time and resolves true; false when the card has none or the duel moved on.
// sound/voice/music are callbacks from mobile.js; paused() stops the countdown; reduced skips the screen shake and zoom.
// Without the new effects (duel-motion.js newEffectsOn) the card art shows instead of the cut-out. Everything is removed afterwards, even when it is interrupted (page hidden, duel left).
export async function playLegendarySummon(
  code,
  {
    field,
    image,
    sound = () => {},
    voice = () => {},
    music = () => {},
    active = () => true,
    paused = () => false,
    reduced = false,
    // A mod's summons.json look (mod-cosmetics-ui.js modSummonTheme) for a monster the game has none for.
    extra = () => null,
  },
) {
  const theme = legendarySummons[code] || extra(code);
  if (!theme || !field || !active()) return false;
  if (theme.cutInOnly && legacyAnimations()) return false;
  const cutOut = newEffectsOn() ? await monsterCutOut(code) : null;
  if (!active() || !field.isConnected) return false;
  const el = document.createElement("div");
  el.className = "legendary-summon";
  el.style.setProperty("--summon-color", theme.color);
  el.setAttribute("role", "status");
  el.setAttribute("aria-label", theme.name + " summoned");
  const light = document.createElement("div");
  light.className = "legendary-summon-light";
  const label = document.createElement("strong");
  label.textContent = theme.name;
  const cutIn = cutOut && cutInParts(cutOut);
  const art = cutIn?.art || document.createElement("div");
  if (cutIn) {
    el.classList.add("cut-in");
    el.append(light, cutIn.band, art, label);
  } else {
    art.className = "legendary-summon-art";
    art.style.backgroundImage = `url("${image(code)}")`;
    el.append(light, art, label);
  }
  field.append(el);
  if (theme.hearts) {
    for (let i = 0; i < 12; i++) {
      const h = document.createElement("span");
      h.className = "legendary-heart";
      h.textContent = "♥";
      h.style.setProperty("--heart-x", 8 + i * 7.4 + "%");
      h.style.setProperty("--heart-delay", (i % 4) * 0.12 + "s");
      el.append(h);
    }
  }
  // The window is 3 s of wall time; fit the slowed animations inside it so nothing pops.
  const animations = [],
    span = wallMs(3000);
  let timer, watch, stopListening;
  try {
    music(theme.hearts ? "summon-cute" : "summon-epic");
    sound("specialsummon", 0.3);
    timer = setTimeout(() => voice(code), VOICE_AT);
    if (!reduced)
      animations.push(
        field.animate(
          [
            { transform: "translate(0,0)" },
            { transform: "translate(-5px,2px)" },
            { transform: "translate(5px,-3px)" },
            { transform: "translate(-3px,-1px)" },
            { transform: "translate(3px,2px)" },
            { transform: "translate(0,0)" },
          ],
          { duration: 480 },
        ),
      );
    if (cutIn)
      animations.push(...animateCutIn({ ...cutIn, label, light }, span));
    else
      animations.push(...animateCardArt({ art, label, light }, span, reduced));
    await new Promise((resolve) => {
      let remaining = 3000,
        last = performance.now();
      stopListening = onSkip(field, resolve);
      watch = setInterval(() => {
        const now = performance.now();
        if (!paused()) remaining -= now - last;
        last = now;
        if (
          remaining <= 0 ||
          !active() ||
          !field.isConnected ||
          document.hidden
        )
          resolve();
      }, 50);
    });
  } finally {
    clearTimeout(timer);
    clearInterval(watch);
    stopListening?.();
    for (const a of animations) a.cancel();
    el.remove();
  }
  return true;
}
