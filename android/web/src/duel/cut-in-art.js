// The official cut-out pictures of monsters for the Summon cut-in, imported by legendary-summon.js and mobile.js. The
// files are assets/img/cutins/monsters/<card id>.webp.
import { assetURL } from "../core/startup-assets.js";
import { newEffectsOn } from "./duel-motion.js";
// Monsters with an official transparent picture in a Konami video game (Master Duel, Duel Links and others).
const MONSTERS = new Set([
  102380, 2504891, 5405694, 6150044, 9748752, 10000000, 10000010, 10000020,
  10485110, 11901678, 12600382, 13756293, 15013468, 18891691, 19877898,
  22056710, 23995346, 25833572, 27134689, 30208479, 31829185, 32240937,
  36354007, 38033121, 38999506, 39674352, 40737112, 41462083, 46986414,
  48229808, 48579379, 48948935, 49064413, 50705071, 51402177, 53183600,
  53347303, 54752875, 55737443, 61441708, 61505339, 62873545, 64681432,
  66889139, 72443568, 73879377, 74677422, 75347539, 76862289, 77585513,
  78193831, 85605684, 86327225, 87751584, 87997872, 88619463, 89631139,
  90660762, 91512835, 91998119, 94568601, 96561011, 98502113, 99267150,
  99551425,
]);
// How long a picture may take to load before the effect goes on without it.
const LOAD_LIMIT_MS = 700;
const loaded = new Map();
// Loads and decodes a picture once; resolves to the <img>, or null when it cannot be read.
function load(path) {
  let picture = loaded.get(path);
  if (!picture) {
    const img = new Image();
    img.alt = "";
    img.src = assetURL(path);
    picture = img.decode().then(
      () => img,
      () => {
        loaded.delete(path);
        return null;
      },
    );
    loaded.set(path, picture);
  }
  return picture;
}
const monsterPath = (code) => `assets/cutins/monsters/${code}.webp`;
// The monster's cut-out as a loaded <img>, or null when it has none or it is not ready in time.
export function monsterCutOut(code) {
  if (!MONSTERS.has(Number(code))) return Promise.resolve(null);
  return Promise.race([
    load(monsterPath(code)),
    new Promise((resolve) => setTimeout(resolve, LOAD_LIMIT_MS, null)),
  ]);
}
// Loads the cut-outs of a duel's cards before they are shown.
export function warmCutOuts(codes) {
  if (!newEffectsOn()) return;
  for (const code of new Set(codes.map(Number)))
    if (MONSTERS.has(code)) void load(monsterPath(code));
}
