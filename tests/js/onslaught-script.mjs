// Scripted three-player duels for the engine tests: place cards by hand, then answer the engine's questions.
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgQueryFlags as Q,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
  SelectIdleCMDAction as I,
} from "../../android/web/vendor/package/dist/index.js";
import { OnslaughtDuel } from "../../android/web/src/onslaught/onslaught-duel.js";
import { engineBuilt, loadEngine, randomAnswer } from "./onslaught-engine.mjs";

export const CARDS = {
  destinyBoard: 94212438,
  spiritI: 31893528,
  spiritN: 67287533,
  spiritA: 94772232,
  spiritL: 30170981,
  exodiaHead: 33396948,
  exodiaLeftArm: 7902349,
  exodiaRightArm: 70903634,
  exodiaLeftLeg: 44519536,
  exodiaRightLeg: 8124921,
  lastTurn: 28566710,
  magicalLibrary: 70791313,
  orichalcos: 48179391,
  upstartGoblin: 70368879,
  maskOfDispel: 20765952,
  maskOfTheAccursed: 56948373,
  nightmareWheel: 54704216,
  darkHole: 53129443,
  sangan: 26202165,
  swordsman: 85255550,
  summonedSkull: 70781052,
  timeMachine: 80987696,
  lifeAbsorbing: 14318794,
  kunai: 37390589,
  confiscation: 17375316,
  archfiendSoldier: 49881766,
  blastSphere: 26302522,
  fallingDown: 32919136,
  kiseitai: 4266839,
  brainJacker: 40267580,
  axeOfDespair: 40619825,
  bigBangShot: 61127349,
  finalCountdown: 95308449,
  geminiElf: 69140098,
  gravityBind: 85742772,
  inabaWhiteRabbit: 77084837,
  megamorph: 22046459,
  mysticalElf: 15025844,
  snatchSteal: 45986603,
  removeBrainwashing: 94739788,
  spellbindingCircle: 18807109,
  swords: 72302403,
  timeSeal: 35316708,
  viserDes: 56043446,
};
const DECK_SIZE = 30;
const MAX_ANSWERS = 2000;
export const engine = engineBuilt() ? await loadEngine() : null;

// Every Deck is the same card that does nothing by itself, so only the cards a test places matter.
const filler = () => ({
  main: Array(DECK_SIZE).fill(CARDS.mysticalElf),
  extra: [],
});

export function duelWith(setup, options = {}) {
  return new OnslaughtDuel({
    ...engine,
    seed: 1,
    order: "pairs",
    attackBanTurns: 0,
    decks: [filler(), filler(), filler()],
    setup,
    ...options,
  });
}

// The answer that does as little as possible.
export function passAnswer(prompt) {
  if (prompt.type === M.SELECT_IDLECMD)
    return { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
  if (prompt.type === M.SELECT_BATTLECMD)
    return { type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null };
  if (prompt.type === M.SELECT_CHAIN)
    return { type: R.SELECT_CHAIN, index: prompt.forced ? 0 : null };
  if (prompt.type === M.SELECT_EFFECTYN)
    return { type: R.SELECT_EFFECTYN, yes: false };
  if (prompt.type === M.SELECT_YESNO)
    return { type: R.SELECT_YESNO, yes: false };
  return randomAnswer(prompt, () => 0, engine.cardData);
}

// Passes until turn `turn` has started and asks its player what to do.
export function passUntil(duel, turn) {
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const { prompt, result } = duel.run();
    if (result) throw new Error(`The duel ended before turn ${turn}`);
    if (duel.game.turn >= turn && prompt.type === M.SELECT_IDLECMD)
      return prompt;
    duel.respond(passAnswer(prompt));
  }
  throw new Error(`Turn ${turn} did not start`);
}

// Passes until the duel is over.
export function passToResult(duel) {
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const { prompt, result } = duel.run();
    if (result) return result;
    duel.respond(passAnswer(prompt));
  }
  throw new Error("The duel did not end");
}

// Activates `code` from the current Main Phase, aiming every choice at the first `target` offered.
export function activate(duel, prompt, code, target) {
  const index = prompt.activates.findIndex((card) => card.code === code);
  if (index < 0) throw new Error(`Card ${code} cannot be activated`);
  duel.respond({ type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index });
  return finishAction(duel, target);
}

// Answers what an activation or summon asks until the Main Phase is waiting for a command again.
function finishAction(duel, target) {
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const next = duel.run().prompt;
    if (next.type === M.SELECT_IDLECMD) return next;
    const wanted = next.selects?.findIndex((card) => card.code === target);
    if (next.type === M.SELECT_CARD && wanted >= 0)
      duel.respond({ type: R.SELECT_CARD, indicies: [wanted] });
    else duel.respond(passAnswer(next));
  }
  throw new Error("The action did not finish");
}

// Normal Summons `code` from the current Main Phase, aiming its effect at the first `target` offered.
export function summon(duel, prompt, code, target) {
  const index = prompt.summons.findIndex((card) => card.code === code);
  if (index < 0) throw new Error(`Card ${code} cannot be summoned`);
  duel.respond({ type: R.SELECT_IDLECMD, action: I.SELECT_SUMMON, index });
  return finishAction(duel, target);
}

// Flip Summons `code` from the current Main Phase, aiming its effect at the first `target` offered.
export function flipSummon(duel, prompt, code, target) {
  const index = prompt.pos_changes.findIndex((card) => card.code === code);
  if (index < 0) throw new Error(`Card ${code} cannot be flipped`);
  duel.respond({
    type: R.SELECT_IDLECMD,
    action: I.SELECT_POS_CHANGE,
    index,
  });
  return finishAction(duel, target);
}

// Enters the Battle Phase, if there is one, and returns the attacks on offer.
export function attacks(duel, prompt) {
  if (!prompt.to_bp) return [];
  duel.respond({ type: R.SELECT_IDLECMD, action: I.TO_BP, index: null });
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const next = duel.run().prompt;
    if (next.type === M.SELECT_BATTLECMD) return next.attacks;
    duel.respond(passAnswer(next));
  }
  throw new Error("The Battle Phase did not start");
}

// Passes until turn `turn` or the end of the duel, activating `code` whenever it is offered in answer to something.
// Returns whether it was offered, and the result if the duel ended.
export function passOffering(duel, code, turn) {
  let offered = false;
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const { prompt, result } = duel.run();
    if (result || duel.game.turn >= turn) return { offered, result };
    const index = prompt.selects?.findIndex((card) => card.code === code);
    if (prompt.type === M.SELECT_CHAIN && index >= 0) {
      offered = true;
      duel.respond({ type: R.SELECT_CHAIN, index });
    } else duel.respond(passAnswer(prompt));
  }
  throw new Error(`Turn ${turn} did not start`);
}

// Attacks with the first monster that can, then passes as passOffering does.
export function attackOffering(duel, prompt, code, turn) {
  if (!attacks(duel, prompt).length) throw new Error("Nothing can attack");
  duel.respond({ type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 });
  return passOffering(duel, code, turn);
}

// The card `code` of `seat` in one location, or undefined.
export const find = (duel, seat, location, code) =>
  duel
    .cards(seat, location, Q.CODE | Q.POSITION | Q.ATTACK)
    .find((card) => card?.code === code);

export const count = (duel, seat, location) =>
  duel.cards(seat, location, Q.CODE).filter((card) => card?.code).length;

export const handSize = (duel, seat) => count(duel, seat, L.HAND);
