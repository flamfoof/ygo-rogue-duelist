// Relic-aware CPU play (2026-12-27): moves the CPU makes differently because of a relic, for whichever seat owns it.
// That is the CPU opponent with its own relics, and the player's seat while Millennium Puzzlebox lets the CPU play the
// player's Duels. duel.js auto() runs relicPlay after the policy picked its move, so a rule only changes a move the relic
// makes wrong. Each rule reads only what the deciding seat can see: relics are public, hidden cards stay hidden.
// Rules switch per seat for the paired deck sims: e.cpuRelicRules[name] = [seat0, seat1] (or true/false for both);
// otherwise the default below applies. A rule is here only if the CPU won as often or more often with it on two seed
// sets; rules tried for Reversed Duel, Bloodletting and The Dimensional Sovereign lost and were removed.
import { L, M, R, I, B } from "../engine/engine.js";
import { ruleFired } from "./human-rules.js";
import { answerRelicPrompt } from "./relic-prompts.js";

export const RELIC_RULES = {
  // The bounded lethal battle search in duel.js chooseDecision also runs for the player's seat (Puzzlebox).
  autopilotLethal: true,
  defenseAttacks: true,
  // relic-combos.js: coin, dice and Field Spell cards a relic makes better.
  relicCombos: true,
  // relic-holds.js: attacks and Fusions a relic makes a bad idea.
  kamikazeHold: true,
  wildFusionHold: true,
  // relic-prompts.js answers the questions relics ask.
  relicPrompts: true,
};

// Defense Position monsters attack with their DEF; under Shield Bash, Attack Position monsters cannot attack at all.
export const SHIELD_BASH = "cursed_shield_bash";
export const LABYRINTH_BASTION = "labyrinth_bastion";
// Attack target prompt (system string 549, "Select the target to attack").
const ATTACK_TARGET_HINT = 549;
// What a monster on the field is worth beside the LP it can take: about one card's worth, plus half its ATK.
const CARD_WORTH = 1000;
// A sure win or loss, far beyond any other value.
const DECISIVE = 1000000;
const POS_FACEUP_ATTACK = 0x1,
  POS_FACEUP = 0x5,
  POS_DEFENSE = 0xc;
// Main Phase 1 (the core's PHASE_MAIN1).
const PHASE_MAIN1 = 0x04;
// A monster whose text does something when it is Normal Summoned is still Summoned, not Set.
const SUMMON_TRIGGER = /\b(?:is|was|are) (?:Normal |Tribute )?Summoned\b/i;

export function relicRule(e, p, name) {
  const v = e?.cpuRelicRules?.[name],
    on = Array.isArray(v) ? v[p] : v;
  return on === undefined || on === null ? !!RELIC_RULES[name] : !!on;
}

const owns = (duel, side, key) =>
  (duel.aiModifiers?.activeRelics?.[side] || []).includes(key);

/** The CPU's move with its relics in mind: `decision` itself, or the move a relic rule prefers. */
export function relicPlay(duel, m, decision, smartFor) {
  if (!m || !decision) return decision;
  if (m.relic && relicRule(duel, m.player, "relicPrompts")) {
    const answer = answerRelicPrompt(duel, m, smartFor());
    if (answer) {
      ruleFired(duel, "relicPrompts", m.player);
      return answer;
    }
  }
  if (m.type === M.SELECT_BATTLECMD)
    return defenseBattle(duel, m, decision, smartFor);
  if (m.type === M.SELECT_CARD)
    return defenseTarget(duel, m, decision, smartFor);
  if (m.type === M.SELECT_IDLECMD) return bashSetup(duel, m, decision);
  return decision;
}

// True when `p` owns Shield Bash or Labyrinth Bastion and the rule is on: a Defense Position attacker swings with its DEF.
const bashing = (duel, p) =>
  (owns(duel, p, SHIELD_BASH) || owns(duel, p, LABYRINTH_BASTION)) &&
  relicRule(duel, p, "defenseAttacks");
// True when monster `c` is in Defense Position (face-up or Set).
const fromDefense = (c) => !!c && !!(c.position & POS_DEFENSE);

// The value of one battle for `p` whose attacker hits with its DEF, from what `p` can see (a Set monster's DEF is the
// policy's guess): damage dealt minus damage taken, plus the worth of monsters destroyed.
function battleValue(duel, smart, p, attacker, target) {
  const power = attacker.defense || 0,
    theirLp = duel.lp[1 - p],
    ourLp = duel.lp[p];
  const worth = (c) => CARD_WORTH + Math.max(0, c.attack || 0) / 2;
  const outcome = (them, us, theirsLost, oursLost) => {
    if (them >= theirLp) return DECISIVE;
    if (us >= ourLp) return -DECISIVE;
    return (
      them -
      us +
      (theirsLost ? worth(target) : 0) -
      (oursLost ? worth(attacker) : 0)
    );
  };
  if (!target) return outcome(power, 0, false, false);
  const faceUp = !!(target.position & POS_FACEUP),
    attackPosition = !!(target.position & POS_FACEUP_ATTACK);
  if (faceUp && attackPosition) {
    const theirs = smart.combatPower(target, attacker);
    if (power > theirs) return outcome(power - theirs, 0, true, false);
    if (power < theirs) return outcome(0, theirs - power, false, true);
    return outcome(0, 0, true, true);
  }
  const defense = faceUp ? target.defense || 0 : smart.hiddenDefense(target);
  if (power > defense)
    return outcome(
      smart.pierce(attacker) ? power - defense : 0,
      0,
      true,
      false,
    );
  return outcome(0, defense - power, false, false);
}

// The best battle each Defense Position attacker can fight: { index, target, value } (target null = direct attack).
function battleOptions(duel, m, smart) {
  const p = m.player,
    field = duel.query(p, L.MZONE),
    theirs = duel.query(1 - p, L.MZONE).filter(Boolean);
  return m.attacks
    .map((c, index) => ({ c, index, attacker: field[c.sequence] }))
    .filter(({ attacker }) => fromDefense(attacker))
    .map(({ c, index, attacker }) => {
      if (duel.attackLooping?.(p, c))
        return { index, attacker, target: null, value: -DECISIVE };
      const choices = theirs.map((target) => ({
        target,
        value: battleValue(duel, smart, p, attacker, target),
      }));
      if (c.can_direct || !theirs.length)
        choices.push({
          target: null,
          value: battleValue(duel, smart, p, attacker, null),
        });
      const best = choices.sort((x, y) => y.value - x.value)[0];
      return { index, attacker, ...best };
    });
}

// The move that leaves the Battle Phase without attacking, when the core offers one.
const stopAttacking = (m) =>
  m.to_m2 || m.to_ep
    ? {
        type: R.SELECT_BATTLECMD,
        action: m.to_m2 ? B.TO_M2 : B.TO_EP,
        index: null,
      }
    : null;

// At the Battle Phase menu under Shield Bash / Labyrinth Bastion. The policy reads a Defense Position attacker's ATK, so
// those attackers are judged by their DEF here: one with a good battle attacks when the policy would stop, and one the
// policy sent into a losing battle stays back. An attack the policy chose with an Attack Position attacker stays.
function defenseBattle(duel, m, decision, smartFor) {
  const p = m.player;
  if (
    ![B.SELECT_BATTLE, B.TO_M2, B.TO_EP].includes(decision.action) ||
    !m.attacks?.length ||
    !bashing(duel, p)
  )
    return decision;
  const field = duel.query(p, L.MZONE);
  const judged = (index) => fromDefense(field[m.attacks[index]?.sequence]);
  if (!m.attacks.some((_, i) => judged(i))) return decision;
  if (decision.action === B.SELECT_BATTLE && !judged(decision.index))
    return decision;
  const options = battleOptions(duel, m, smartFor());
  const best = options.sort((x, y) => y.value - x.value)[0];
  duel.relicBattlePick = null;
  const chosen =
    decision.action === B.SELECT_BATTLE
      ? options.find((o) => o.index === decision.index)
      : null;
  if (best && best.value > 0) {
    const pick = chosen && chosen.value > 0 ? chosen : best;
    duel.relicBattlePick = {
      player: p,
      turn: duel.turn,
      sequence: m.attacks[pick.index].sequence,
      target: pick.target,
    };
    if (pick === chosen) return decision;
    ruleFired(duel, "defenseAttacks", p);
    return {
      type: R.SELECT_BATTLECMD,
      action: B.SELECT_BATTLE,
      index: pick.index,
    };
  }
  if (decision.action !== B.SELECT_BATTLE) return decision;
  const stop = stopAttacking(m);
  if (stop) ruleFired(duel, "defenseAttacks", p);
  return stop || decision;
}

// At the attack target prompt of a Defense Position attacker: the target the Battle Phase pick was made for, else the
// best battle for this attacker by its DEF.
function defenseTarget(duel, m, decision, smartFor) {
  const p = m.player;
  if (
    duel.selectionHint !== ATTACK_TARGET_HINT ||
    duel.attacker?.player !== p ||
    !m.selects?.length ||
    !m.selects.every((c) => c.controller !== p && c.location === L.MZONE) ||
    !bashing(duel, p)
  )
    return decision;
  const attacker = duel.query(p, L.MZONE)[duel.attacker.sequence];
  if (!fromDefense(attacker)) return decision;
  const pick = duel.relicBattlePick,
    theirs = duel.query(1 - p, L.MZONE);
  let index = -1;
  if (
    pick?.player === p &&
    pick.turn === duel.turn &&
    pick.target &&
    pick.sequence === duel.attacker.sequence
  )
    index = m.selects.findIndex((c) => c.sequence === pick.target.sequence);
  if (index < 0) {
    const smart = smartFor();
    index = m.selects
      .map((c, i) => ({
        i,
        value: battleValue(duel, smart, p, attacker, theirs[c.sequence] || c),
      }))
      .sort((x, y) => y.value - x.value)[0].i;
  }
  if (decision.indicies?.length === 1 && decision.indicies[0] === index)
    return decision;
  ruleFired(duel, "defenseAttacks", p);
  return { type: R.SELECT_CARD, indicies: [index] };
}

// Shield Bash / Labyrinth Bastion in Main Phase 1. Before the Battle Phase, an Attack Position monster that hits harder
// with its DEF changes to Defense Position (under Shield Bash, any with DEF: in Attack Position it cannot attack). Under
// Shield Bash a monster is Set rather than Normal Summoned in Attack Position, unless its text needs the Summon.
function bashSetup(duel, m, decision) {
  const p = m.player,
    bash = owns(duel, p, SHIELD_BASH);
  if (!bashing(duel, p)) return decision;
  if (
    bash &&
    decision.action === I.SELECT_SUMMON &&
    (duel.cards?.get?.(m.summons[decision.index]?.code)?.level || 0) <= 4
  ) {
    const code = m.summons[decision.index]?.code,
      text = duel.cards?.get?.(code)?.desc || "",
      set = (m.monster_sets || []).findIndex((c) => c.code === code);
    if (set >= 0 && !SUMMON_TRIGGER.test(text)) {
      ruleFired(duel, "defenseAttacks", p);
      return {
        type: R.SELECT_IDLECMD,
        action: I.SELECT_MONSTER_SET,
        index: set,
      };
    }
  }
  if (
    duel.phase !== PHASE_MAIN1 ||
    ![I.TO_BP, I.TO_EP].includes(decision.action)
  )
    return decision;
  const field = duel.query(p, L.MZONE);
  const change = (m.pos_changes || []).findIndex((c) => {
    const live = field[c.sequence];
    if (!live || !(live.position & POS_FACEUP_ATTACK)) return false;
    const atk = live.attack || 0,
      def = live.defense || 0;
    return bash ? def > 0 && def * 2 >= atk : def > atk;
  });
  if (change < 0) return decision;
  ruleFired(duel, "defenseAttacks", p);
  return { type: R.SELECT_IDLECMD, action: I.SELECT_POS_CHANGE, index: change };
}
