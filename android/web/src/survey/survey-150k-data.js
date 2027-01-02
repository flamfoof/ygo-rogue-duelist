// What the Deep Dive minigame and the results page of the 150K poll read: the vote totals (survey-150k-votes.json, from
// tools/survey_150k_votes.py) joined with the poll's own answer tiles, which know every picture.
import { pollQuestions } from "./survey-150k.js";
import { curseDescription } from "../packs/experience-ui.js";
import { esc } from "./survey-common.js";

// Ahead of the pictures the main menu loads in the background, so the window opens at once.
const loadJSON = async (file) => {
  const response = await fetch(file, { priority: "high" });
  if (!response.ok) throw Error(`${file} is missing`);
  return response.json();
};
let votes = null,
  map = null;
export const loadVotes = async () =>
  (votes ??= await loadJSON("survey-150k-votes.json"));
export const loadWorldMap = async () =>
  (map ??= await loadJSON("survey-map.json"));

// The poll offered both regions of a pack; they count as one answer.
const plainName = (name) => name.replace(/ \((JP|EN|\d+)\)$/, "");
// Question ID -> answer name -> its tile { key, src, face, info }.
let tiles = null;
function tileOf(question, name) {
  tiles ??= new Map(
    pollQuestions().map(({ id, items }) => {
      const byName = new Map();
      for (const item of items) {
        const shown = id === "fav_pack" ? plainName(item.name) : item.name;
        if (!byName.has(shown)) byName.set(shown, item);
      }
      return [id, byName];
    }),
  );
  return tiles.get(question)?.get(name);
}
// An answer's picture. A curse keeps its own colour through the curse rows' classes (.curse-tint).
export function answerPicture(question, name, cls = "") {
  const tile = tileOf(question, name);
  if (!tile) return `<span class="${cls}"></span>`;
  const tint = tile.info === "curse" ? `curse-tint curse-${esc(tile.key)}` : "";
  const image = `<img class="${cls} ${tile.face ? "face" : ""}" loading="lazy" decoding="async" src="${esc(tile.src)}" alt="">`;
  return tint ? `<span class="tinted ${tint}">${image}</span>` : image;
}
// Fetches a picture before it is shown.
export function preloadPicture(question, name) {
  const tile = tileOf(question, name);
  if (tile) new Image().src = tile.src;
}
// What a relic or curse does, or "" for any other answer.
export function answerEffect(content, question, name) {
  const tile = tileOf(question, name);
  if (tile?.info === "relic") return content.artifacts[tile.key][2];
  return tile?.info === "curse" ? curseDescription(content, tile.key) : "";
}
// A pack can also be named by its set code (LOB).
function packCodes(content, name) {
  return content.packs
    .filter((pack) => pack.name === name)
    .map((pack) => /^(?:EN|JP)-(\w{2,4})$/.exec(pack.id)?.[1])
    .filter(Boolean);
}
// The answers a dive accepts: [{ name, votes, codes }], most votes first. Relics added while the poll ran are left out.
export function diveAnswers(content, question) {
  const { counts, unpicked, late } = votes.questions[question];
  const skip = new Set(late);
  return [...counts, ...unpicked.map((name) => [name, 0])]
    .filter(([name]) => !skip.has(name))
    .map(([name, count]) => ({
      name,
      votes: count,
      codes: question === "fav_pack" ? packCodes(content, name) : [],
    }));
}
