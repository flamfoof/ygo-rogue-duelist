// When "Chain sometimes" asks about a card: the moments (an attack is declared, the opponent Summons, the End Phase...)
// and every game card's own list of them. The lists are in generated/chain-moments.js, written by tools/chain_moments.mjs
// from assets/data/chain-moments.json (chosen by hand) and the card scripts. Used by duel-presentation.js.
import { OcgHintTiming as Timing } from "../../vendor/package/dist/index.js";
import { CHAIN_RULES } from "../generated/chain-moments.js";
// Timing and phase numbers are the engine's: OcgHintTiming bit flags, and OcgPhase values (1 Draw, 2 Standby, 4 Main 1,
// 8 Battle, 256 Main 2, 512 End Phase).
const ANY_SUMMON = Timing.SUMMON | Timing.SPSUMMON | Timing.FLIPSUMMON;
const PHASE_DRAW = 1;
const PHASE_STANDBY = 2;
const PHASE_MAIN1 = 4;
const PHASE_BATTLE_START = 8;
const PHASE_MAIN2 = 256;
const PHASE_END = 512;
const LOCATION_HAND = 0x02;
const LOCATION_SZONE = 0x08;
const POS_FACEUP = 5; // face-up Attack Position (1) | face-up Defense Position (4)
const TYPE_MONSTER = 1;
// Moment name -> test (timing bits, current chain, phase, is it my turn). A mod card names them in its chain_ask list,
// so they keep their names and meaning (mod-maker/chain-ask.js lists the same keys).
export const CHAIN_MOMENTS = {
  any: () => true,
  summon: (timing) => !!(timing & ANY_SUMMON),
  attack: (timing) => !!(timing & Timing.ATTACK),
  damage_step: (timing) =>
    !!(timing & (Timing.DAMAGE_STEP | Timing.DAMAGE_CAL)),
  chain: (timing, chain) => chain.length > 0,
  battle_start: (timing, chain, phase) =>
    !!(timing & Timing.BATTLE_START) || phase === PHASE_BATTLE_START,
  before_battle: (timing, chain, phase, mine) =>
    !mine && phase === PHASE_MAIN1 && !!(timing & Timing.MAIN_END),
  draw_phase: (timing, chain, phase) =>
    !!(timing & Timing.DRAW_PHASE) || phase === PHASE_DRAW,
  standby: (timing, chain, phase) =>
    !!(timing & Timing.STANDBY_PHASE) || phase === PHASE_STANDBY,
  end_phase: (timing, chain, phase) =>
    !!(timing & Timing.END_PHASE) || phase === PHASE_END,
  set: (timing) => !!(timing & (Timing.MSET | Timing.SSET)),
  destroyed: (timing) => !!(timing & Timing.DESTROY),
  to_grave: (timing) => !!(timing & Timing.TOGRAVE),
  damage: (timing) => !!(timing & Timing.DAMAGE),
  recover: (timing) => !!(timing & Timing.RECOVER),
  draw: (timing) => !!(timing & Timing.DRAW),
  position: (timing) => !!(timing & Timing.POS_CHANGE),
};
// Your own Main Phase: a card that can be used at any time is on the field to click there, so your own effects are no
// reason to ask about it. A card players do use right after their own Summon has "summon" instead of "enemy_summon", and
// one they chain to their own effects has "chain" instead of "reply".
const inOwnMainPhase = (phase, mine) =>
  mine === true && (phase === PHASE_MAIN1 || phase === PHASE_MAIN2);
// Your own effect that clears more than one card (Heavy Storm, Giant Trunade): what it takes is lost if not chained.
const CLEARS_CARDS =
  /\b(?:destroy|return|banish|shuffle|send|remove)\b[^.]{0,40}\b(?:all|every|each|as many)\b/i;
const targetsOwnCard = (link, choice, prompt) =>
  !!link.targets?.some(
    (target) =>
      target.controller === prompt.player &&
      target.location === choice.location &&
      target.sequence === choice.sequence,
  );
// True if one of your own chain links takes the offered card: it targets it, or it clears the field.
const threatensOwnCard = (link, choice, prompt, context) =>
  targetsOwnCard(link, choice, prompt) ||
  CLEARS_CARDS.test(context.card?.(link.code)?.desc || "");
// An effect that clears Spells and Traps, whoever controls it. CLEARS_CARDS also matches one that only clears monsters.
const CLEARS_BACKROW =
  /\b(?:destroy|return|banish|shuffle|send|remove)\b[^.]{0,40}\b(?:all|every|each|as many)\b[^.]{0,40}\b(?:spells?|traps?|cards)\b/i;
// The damage a burn card states: "Inflict 500 damage", "Decrease your opponent's Life Points by 300 points".
const BURN_DAMAGE =
  /\b(?:inflict|decrease your opponent[’']s life points by) (\d+)/i;
// The game cards' extra moments: test(window), with the window built by chainWindow().
const GAME_MOMENTS = {
  // A Summon outside your own Main Phase.
  enemy_summon: ({ timing, phase, mine }) =>
    !!(timing & ANY_SUMMON) && !inOwnMainPhase(phase, mine),
  // An answer to a chain: an opponent's link, or your own that would cost you this card.
  reply: ({ chain, phase, mine, prompt, context }, choice) =>
    chain.length > 0 &&
    (!inOwnMainPhase(phase, mine) ||
      chain.some(
        (link) =>
          (link.controller ?? link.player) !== prompt.player ||
          threatensOwnCard(link, choice, prompt, context),
      )),
  // An effect in the chain takes the offered card: it targets it, or it clears the Spells and Traps.
  threat: ({ chain, prompt, context }, choice) =>
    chain.some(
      (link) =>
        targetsOwnCard(link, choice, prompt) ||
        CLEARS_BACKROW.test(context.card?.(link.code)?.desc || ""),
    ),
  // A chain of your own effects only.
  own_chain: ({ chain, prompt }) =>
    chain.length > 0 &&
    chain.every((link) => (link.controller ?? link.player) === prompt.player),
  // The opponent has just drawn, and the damage this card states would win the duel.
  wins: ({ timing, mine, context }, choice) => {
    if (mine || !(timing & Timing.DRAW)) return false;
    const stated = BURN_DAMAGE.exec(context.card?.(choice.code)?.desc || "");
    return !!stated && Number(stated[1]) >= context.enemyLp;
  },
  // While a monster is being Summoned, when a Summon can be negated: the core sends that window without timing bits.
  summoning: ({ timing, chain }) => !timing && !chain.length,
  // The start of the Damage Step, after a face-down monster is flipped by the attack.
  damage_start: ({ timing }) => !!(timing & Timing.DAMAGE_STEP),
  // A chain has just finished resolving.
  chain_end: ({ timing, chain }) =>
    !chain.length && !!(timing & Timing.CHAIN_END),
  battle_begin: ({ timing }) => !!(timing & Timing.BATTLE_START),
  // The end of the opponent's Main Phase 1, while they have a monster that could attack.
  before_attacks: ({ timing, phase, mine, context }) =>
    mine === false &&
    phase === PHASE_MAIN1 &&
    context.attackers !== 0 &&
    !!(timing & Timing.MAIN_END),
  // A card was added to a hand outside the Draw Phase.
  search: ({ timing, phase }) =>
    !!(timing & Timing.TOHAND) && phase !== PHASE_DRAW,
};
for (const [name, test] of Object.entries(CHAIN_MOMENTS))
  GAME_MOMENTS[name] = ({ timing, chain, phase, mine }) =>
    test(timing, chain, phase, mine);
export const GAME_MOMENT_NAMES = Object.keys(GAME_MOMENTS);

// "end_phase:theirs attack" -> [{test, mine}]; mine is undefined for a moment of both players' turns.
const parseMoments = (text) =>
  text
    ? text.split(" ").map((entry) => {
        const [name, turn] = entry.split(":");
        return { test: GAME_MOMENTS[name], mine: turn && turn === "mine" };
      })
    : null;
let rules = null;
// Card ID -> {activate, effect}: the moments for playing it from the hand or face-down, and for its effect once it is
// face-up (or in the GY). Read once, at the first chain window.
function rulesById() {
  if (rules) return rules;
  rules = new Map();
  for (const [activateText, effectText, ids] of CHAIN_RULES) {
    const rule = {
      activate: parseMoments(activateText),
      effect: parseMoments(effectText),
    };
    for (const id of ids) rules.set(id, rule);
  }
  return rules;
}
// The parts of a chain window the moments look at. `prompt` is the SELECT_CHAIN message.
export function chainWindow(prompt, activeChain, context) {
  return {
    timing:
      Number(prompt.hint_timing || 0) | Number(prompt.hint_timing_other || 0),
    chain: activeChain,
    phase: Number(context.phase || 0),
    mine:
      context.turnPlayer === undefined
        ? null
        : context.turnPlayer === prompt.player,
    prompt,
    context,
  };
}
// A Spell or Trap in the hand or face-down is being played; anything else uses an effect.
const isActivation = (choice, card) =>
  !(Number(card?.data?.type || 0) & TYPE_MONSTER) &&
  (choice.location === undefined ||
    choice.location === LOCATION_HAND ||
    (choice.location === LOCATION_SZONE &&
      !(Number(choice.position) & POS_FACEUP)));
// Does this moment suit the card? true or false by its own list; null for a card without one: a mod's or a randomized
// card, or one whose text a mod changed.
export function cardWantsWindow(choice, window) {
  const card = window.context.card?.(choice.code);
  if (card?.mod_changed) return null;
  const rule = rulesById().get(Number(choice.code));
  if (!rule) return null;
  const moments = isActivation(choice, card)
    ? rule.activate || rule.effect
    : rule.effect || rule.activate;
  return moments.some(
    ({ test, mine }) =>
      (mine === undefined || window.mine === null || mine === window.mine) &&
      test(window, choice),
  );
}
