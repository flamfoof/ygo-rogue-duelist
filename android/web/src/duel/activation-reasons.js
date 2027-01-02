// "Why can't I?" (2026-11-14). When the engine offers no Activate for your Spell or Trap in hand or Set on the field,
// its action menu shows a greyed Activate whose tap explains why. Only reasons the game state proves are named:
// turn, phase, whether the prompt is yours, the turn a card was Set, free zones, and the LP costs our own relics and
// curses add (Trapbound Idol, Spell/Trap Jammer). Everything else gets the generic line. Read-only: nothing here asks
// the engine to try an activation, and it runs once when the menu opens.
// Monster effects are left out: whether a monster even has an effect you could activate now is not knowable cheaply.
// EDOPro card type bits (TYPE_SPELL 0x2, TYPE_TRAP 0x4, TYPE_QUICKPLAY 0x10000, TYPE_FIELD 0x80000, TYPE_COUNTER 0x100000).

const TYPE_SPELL = 0x2,
  TYPE_TRAP = 0x4,
  TYPE_QUICKPLAY = 0x10000,
  TYPE_FIELD = 0x80000,
  TYPE_COUNTER = 0x100000;
// STATUS_SET_TURN 0x10: the card was Set this turn. PHASE_MAIN1 0x4 / PHASE_MAIN2 0x200 are the core's phase bits.
const STATUS_SET_TURN = 0x10,
  PHASE_MAIN1 = 0x4,
  // Note: in the core 0x200 is PHASE_END and Main Phase 2 is 0x100, so this check matches the End Phase, not Main
  // Phase 2. Kept as it is on main (this branch does not change behaviour); see the clean-up notes.
  PHASE_MAIN2 = 0x100;

// The texts shown for a greyed Activate (mobile.js opens them when the player taps it).
const POSITION_ATTACK = 0x3; // POS_FACEUP_ATTACK 0x1 | POS_FACEDOWN_ATTACK 0x2
const DOUBLE_SUMMON = 43422537;
// Relics that already give as many Normal Summons as Double Summon does, which its own rule refuses (c43422537.lua).
const EXTRA_SUMMON_RELICS = ["cursed_bloodletting", "cursed_conscription_drum"];
const RELIC_LP_COST = 300; // Trapbound Idol's cost, and Spell/Trap Jammer's before the Challenge LVL doubling
export const ACTIVATION_REASONS = {
  trapInHand: "Traps must be Set before they can be activated.",
  trapSetMainOnly: "Traps can only be Set during your own Main Phase.",
  trapSetTurn: "Traps can’t be activated the turn they’re Set.",
  quickSetTurn: "Quick-Play Spells can’t be activated the turn they’re Set.",
  spellOpponentTurn:
    "It’s your opponent’s turn. This Spell can only be activated in your Main Phase.",
  spellMainOnly: "This Spell can only be activated in your Main Phase.",
  spellInChain:
    "Only Quick-Play Spells and Traps can be activated in response to a card or a Summon.",
  quickHandOpponentTurn:
    "It’s your opponent’s turn. Quick-Play Spells can only be activated from your hand during your turn.",
  wait: "Your opponent is acting. Wait until it’s your move.",
  finishChoice: "Finish the current choice first.",
  zonesFull: "Your Spell & Trap Zones are full.",
  counter:
    "Counter Traps can only be activated in response to the specific action they name.",
  generic: "This card’s activation conditions aren’t met right now.",
  // {0} is the relic that already gives the extra Normal Summons.
  extraSummons:
    "{0} already gives you at least as many Normal Summons as this card would.",
  // activationSuspects (Discord Dec 19): the generic line plus the curses and relics that may be the cause. {0} is their names.
  suspects:
    "This card’s activation conditions aren’t met right now. It may be stopped by {0}.",
};
const SUSPECTS_START = ACTIVATION_REASONS.suspects.split("{0}")[0];
// Spell Sanctuary (shadow relic, 2026-11-19): your Spells are activated only once Set, from the next turn on. {0} is the relic.
const SANCTUARY = {
  hand: "{0}: Spells must be Set before they can be activated.",
  setTurn: "{0}: Spells can’t be activated the turn they’re Set.",
};
// Exported for the Spell Sanctuary test; {0}, {1}, {2} are filled in by the code below.
export const SANCTUARY_PATTERNS = SANCTUARY;
const COST = {
  spell:
    "Can’t pay the cost: {0} makes activating a Spell cost {1} LP, and you have {2} LP.",
  trap: "Can’t pay the cost: {0} makes activating a Trap cost {1} LP, and you have {2} LP.",
};
export const ACTIVATION_COST_PATTERNS = COST;

// Card text that lets a card be activated the turn it is Set; such cards get no 'Set this turn' reason.
export const SET_TURN_TEXT =
  /the turn (it|this card|they) (is|was|are|were) Set/i;
// True when pending-message entry `entry` is my card (controller 0) at this location and sequence.
const own = (entry, loc, seq) =>
  entry &&
  (entry.controller ?? entry.player ?? 0) === 0 &&
  entry.location === loc &&
  entry.sequence === seq;

// Whether a Spell & Trap Zone is free. Narrow Gate closes the outer zones (approved_relic_effects.py), so the open ones are centred.
const ALL_ZONES = 5;
function hasFreeZone(info) {
  const open = Math.max(
      0,
      Math.min(ALL_ZONES, Number(info.modifiers?.spellTrapZones ?? ALL_ZONES)),
    ),
    first = Math.floor((ALL_ZONES - open) / 2);
  for (let i = first; i < first + open; i++) if (!info.spells?.[i]) return true;
  return false;
}
// Why a Trap in the hand cannot be activated: it must be Set, and when it cannot be Set now either, what stops that
// (Discord, 2026-12-25: "why can't I put this card face down?" under a note that only said to Set it).
function handTrapReason(info, inMainPhase) {
  const { pending, loc, seq, M } = info,
    settable =
      pending?.player === 0 &&
      pending.type === M.SELECT_IDLECMD &&
      pending.spell_sets?.some((entry) => own(entry, loc, seq));
  if (settable) return ACTIVATION_REASONS.trapInHand;
  if (!inMainPhase) return ACTIVATION_REASONS.trapSetMainOnly;
  return hasFreeZone(info)
    ? ACTIVATION_REASONS.trapInHand
    : ACTIVATION_REASONS.zonesFull;
}

// Returns the reason text, or '' when no greyed Activate belongs in the menu (the card is not your Spell/Trap in hand
// or Set, or the engine already lists an activation for it).
// info: {code, type, desc, loc, seq, faceDown, status, pending, turnPlayer, phase, lp, spells, fieldCards, modifiers, relicName, relicText, curseName, M, L}
export function activationBlock(info) {
  const { type = 0, desc = "", loc, seq, pending: pending, M, L } = info,
    typeBits = Number(type) || 0;
  const spell = !!(typeBits & TYPE_SPELL),
    trap = !!(typeBits & TYPE_TRAP);
  if (!spell && !trap) return "";
  const set = loc === L.SZONE;
  if (!(loc === L.HAND || (set && info.faceDown))) return "";
  const text = String(desc);
  if (pending?.player === 0) {
    if (
      pending.type === M.SELECT_IDLECMD &&
      pending.activates?.some((entry) => own(entry, loc, seq))
    )
      return "";
    if (
      pending.type === M.SELECT_BATTLECMD &&
      pending.chains?.some((entry) => own(entry, loc, seq))
    )
      return "";
    if (
      pending.type === M.SELECT_CHAIN &&
      pending.selects?.some((entry) => own(entry, loc, seq))
    )
      return "";
  }
  // With Spell Sanctuary, a Set Spell has Quick-Play timing (approved_relic_effects.py, EFFECT_BECOME_QUICK).
  const sanctuary =
      spell &&
      (info.modifiers?.activeRelics?.[0] || []).includes(
        "cursed_spell_sanctuary",
      ),
    sanctuaryName = () =>
      info.relicName?.("cursed_spell_sanctuary") || "Spell Sanctuary";
  if (sanctuary && loc === L.HAND)
    return SANCTUARY.hand.replace("{0}", sanctuaryName());
  if (sanctuary && Number(info.status) & STATUS_SET_TURN)
    return SANCTUARY.setTurn.replace("{0}", sanctuaryName());
  // Spell Ambush (relics_dec10_a.py): Set Spells have Quick-Play speed in the opponent's turn, the turn they were Set too
  // (Discord Dec 19 #8: a Set Cold Wave read "It's your opponent's turn ... only in your Main Phase" under it).
  const ambush =
    spell &&
    set &&
    info.turnPlayer !== 0 &&
    (info.modifiers?.activeRelics?.[0] || []).includes("spell_ambush");
  const quick = spell && (!!(typeBits & TYPE_QUICKPLAY) || sanctuary || ambush),
    reasons = ACTIVATION_REASONS;
  const myTurn = info.turnPlayer === 0,
    main = info.phase === PHASE_MAIN1 || info.phase === PHASE_MAIN2;
  // Card rules first: they hold whatever the timing. A card whose own text makes an exception falls through.
  if (
    trap &&
    loc === L.HAND &&
    !/activate (this card )?(from|in) (your|the) hand/i.test(text)
  )
    return handTrapReason(info, myTurn && main);
  // setTurnException: a face-up card of yours lets cards be activated the turn they are Set (Temple of the Kings).
  if (
    set &&
    (trap || quick) &&
    Number(info.status) & STATUS_SET_TURN &&
    !info.setTurnException &&
    !ambush &&
    !SET_TURN_TEXT.test(text)
  )
    return trap ? reasons.trapSetTurn : reasons.quickSetTurn;
  if (spell && !quick) {
    if (!myTurn) return reasons.spellOpponentTurn;
    if (!main) return reasons.spellMainOnly;
    if (pending?.player === 0 && pending.type === M.SELECT_CHAIN)
      return reasons.spellInChain;
  }
  if (quick && loc === L.HAND && !myTurn) return reasons.quickHandOpponentTurn;
  if (!pending || pending.player !== 0) return reasons.wait;
  if (
    ![M.SELECT_IDLECMD, M.SELECT_BATTLECMD, M.SELECT_CHAIN].includes(
      pending.type,
    )
  )
    return reasons.finishChoice;
  if (spell && loc === L.HAND && !(typeBits & TYPE_FIELD) && !hasFreeZone(info))
    return reasons.zonesFull;
  const cost = activationCost(info, spell);
  if (cost) return cost;
  const locks = lockingCards(info, { trap, quick }).map((card) => card.name);
  if (trap && typeBits & TYPE_COUNTER && !locks.length) return reasons.counter;
  const summonRelic =
    info.code === DOUBLE_SUMMON &&
    EXTRA_SUMMON_RELICS.find((key) =>
      info.modifiers?.activeRelics?.[0]?.includes(key),
    );
  if (summonRelic && !locks.length)
    return reasons.extraSummons.replace(
      "{0}",
      info.relicName?.(summonRelic) || summonRelic,
    );
  const suspects = [
    ...new Set([...locks, ...activationSuspects(info, text, trap)]),
  ];
  return suspects.length
    ? reasons.suspects.replace("{0}", suspects.join(", "))
    : reasons.generic;
}

// Sentences that lock Spells or Traps only for a while, once, or for chosen cards: the card on the field proves nothing.
const PASSING_LOCK_TEXT = /\b(until|when|this turn|this card|selected)\b/i,
  SPELL_LOCK_TEXT =
    /\bSpell Cards\b[^.]*cannot be activated|cannot activate Spell/i,
  QUICK_LOCK_TEXT = /cannot activate Quick-Play Spell/i,
  TRAP_LOCK_TEXT =
    /\bTrap Cards\b[^.]*cannot be activated|cannot activate Trap/i,
  // Anti-Spell Fragrance.
  SET_FIRST_TEXT = /must Set Spell Cards before activating/i;
// The face-up cards on the field whose text stops this Spell or Trap.
// info.fieldCards: {player, loc, seq, name, desc} of every face-up card whose effects are not negated.
function lockingCards(info, { trap, quick }) {
  const inBattle = !!(Number(info.phase) & BATTLE_PHASES);
  const locks = (sentence, player) => {
    if (!trap && SET_FIRST_TEXT.test(sentence)) return true;
    if (/^\s*Your opponent/i.test(sentence) && player === 0) return false;
    if (/during the Battle Phase/i.test(sentence) && !inBattle) return false;
    // "While this card is face-up on the field" is a lasting lock.
    const rule = sentence.replace(/While this card is face-up[^,]*,/i, "");
    if (PASSING_LOCK_TEXT.test(rule)) return false;
    if (trap) return TRAP_LOCK_TEXT.test(rule);
    return SPELL_LOCK_TEXT.test(rule) || (quick && QUICK_LOCK_TEXT.test(rule));
  };
  return (info.fieldCards || []).filter((card) =>
    String(card.desc || "")
      .split(/[.\n]/)
      .some((sentence) => locks(sentence, card.player)),
  );
}

// activationBlock's reason with what it names, for the purple blink (cause-blink.js): relic and curse keys, and cards on
// the field. All three are empty when the card's own conditions or the timing are the reason.
export function activationCause(info) {
  const names = { relics: new Map(), curses: new Map() };
  const noting = (map, nameOf) => (key) => {
    const name = nameOf?.(key) || key;
    map.set(key, name);
    return name;
  };
  const reason = activationBlock({
    ...info,
    relicName: noting(names.relics, info.relicName),
    curseName: noting(names.curses, info.curseName),
  });
  const named = (map) =>
    [...map].filter(([, name]) => reason.includes(name)).map(([key]) => key);
  return {
    reason,
    relics: named(names.relics),
    curses: named(names.curses),
    cards: (info.fieldCards || []).filter(
      (card) => reason.startsWith(SUSPECTS_START) && reason.includes(card.name),
    ),
  };
}

// Discord Dec 19 (TheLarvi: "If a card effect is disabled by a relic there should be some feedback e.g. dark magic curtain
// being disabled by a boss effect"; user: "Fair point"): when only the generic line is left, it names the curses and relics
// whose rule matches what the card itself does. "May": the engine never says why it offers no activation.
// No Specials Allowed (neither player can Special Summon): a card that would Special Summon (not "when ... Special Summoned").
// Ashen Droll and shadow relics such as Mulligan's Offer (no adding from the Deck except by drawing): a card that adds from
// the Deck. An opponent's relic that stops your Traps in their Battle Phase (My Pride and Soul).
const SPECIAL_SUMMON_TEXT = /Special Summon(?!ed|s\b|ing)/i,
  DECK_ADD_TEXT = /\badd\b[^.]{0,80}\bfrom (your|the) Deck to your hand/i,
  BATTLE_PHASES = 0x08 | 0x10 | 0x20 | 0x40 | 0x80;
export function activationSuspects(info, text, trap) {
  const mods = info.modifiers || {},
    curses = mods.activeCurses || [],
    mine = mods.activeRelics?.[0] || [],
    theirs = mods.activeRelics?.[1] || [],
    relicText = (k) => String(info.relicText?.(k) || ""),
    out = [];
  const curse = (k) => {
      if (curses.includes(k)) out.push(info.curseName?.(k) || k);
    },
    relics = (keys, re) => {
      for (const k of keys)
        if (re.test(relicText(k))) out.push(info.relicName?.(k) || k);
    };
  if (SPECIAL_SUMMON_TEXT.test(text)) curse("no_specials");
  if (DECK_ADD_TEXT.test(text)) {
    curse("ashen_droll");
    relics(mine, /You cannot add cards from your Deck to your hand/i);
  }
  if (trap && info.turnPlayer !== 0 && Number(info.phase) & BATTLE_PHASES)
    relics(
      theirs,
      /Your opponent cannot activate Trap Cards during your Battle Phase/i,
    );
  return [...new Set(out)];
}

// LP costs that our own relics and curses add to activating a card (passives.py, approved_relic_effects.py). Each cost
// is checked on its own by the core, so the card cannot be activated when your LP is below the largest one.
function activationCost(info, spell) {
  const lp = Number(info.lp),
    mods = info.modifiers || {},
    relics = mods.activeRelics?.[0] || [],
    curses = mods.activeCurses || [];
  if (!Number.isFinite(lp)) return "";
  const scale = Number(mods.challengeLevel) >= 2 ? 2 : 1,
    costs = [];
  if (spell) {
    const key = ["trapbound_idol", "cursed_trapbound_idol"].find((relic) =>
      relics.includes(relic),
    );
    if (key)
      costs.push([info.relicName?.(key) || "Trapbound Idol", RELIC_LP_COST]);
  }
  const jammer = spell ? "spell_jammer" : "trap_jammer";
  if (curses.includes(jammer))
    costs.push([
      info.curseName?.(jammer) || (spell ? "Spell Jammer" : "Trap Jammer"),
      RELIC_LP_COST * scale,
    ]);
  const top = costs
    .filter((cost) => lp < cost[1])
    .sort((a, b) => b[1] - a[1])[0];
  if (!top) return "";
  return (spell ? COST.spell : COST.trap)
    .replace("{0}", top[0])
    .replace("{1}", top[1])
    .replace("{2}", lp);
}

// flag Dec 9 (c26c782639, "Can't attack and can find no effect for why"): during your Battle Phase, a monster of yours
// the engine lists no attack for gets a greyed Attack that explains why. Read-only, like the greyed Activate. Only
// reasons the state proves are named: Defense Position, and a relic of yours that forbids direct attacks (Anime Rule #2)
// while your opponent controls no monsters. {0} is the relic.
export const ATTACK_REASONS = {
  defense: "Monsters in Defense Position can’t attack.",
  noDirect:
    "{0}: monsters you control can’t attack directly, and your opponent controls no monsters.",
  generic:
    "This monster can’t attack right now. It may have attacked already this turn, or a card, relic or curse stops it.",
  // flag Dec 15 (09948721, 2647fbb2): Shield Bash lets Defense Position monsters attack and stops Attack Position ones, so the
  // Defense Position reason above was wrong for it, and the Attack Position monsters got only the generic one. {0} is the card or relic.
  attackPosition:
    "{0}: monsters in Attack Position can’t attack. Defense Position monsters can.",
  // flag Dec 20 (330ef6a7, 14030e30, 1d9e7ed2, 35c9099d, 604c9add): the stoppers were monsters (2 Marauding Captain,
  // Thousand-Eyes Restrict, the player's own Gora Turtle) or Gravekeeper's Servant with an empty Deck, none of which the
  // note named. Face-up cards on both fields whose text matches ATTACK_BLOCK_TEXT are listed now.
  blockers: " A card on the field may be stopping it: {0}.",
};
export const ATTACK_BLOCK_TEXT =
  /cannot (declare an )?attack|cannot change their battle positions or attack|cannot target [^.]{0,60}for attacks|to declare an attack/i;
// info: {loc, seq, position, pending, opponentMonsters, modifiers, relicName, relicText, M, L}
export function attackBlock(info) {
  const { loc, seq, pending: pending, M, L } = info;
  if (
    loc !== L.MZONE ||
    pending?.player !== 0 ||
    pending.type !== M.SELECT_BATTLECMD ||
    pending.attacks?.some((entry) => own(entry, loc, seq))
  )
    return "";
  const relics = info.modifiers?.activeRelics?.[0] || [],
    find = (re) => relics.find((k) => re.test(info.relicText?.(k) || ""));
  const defenseAttacks = find(
    /Defense Position monsters you control can attack/i,
  );
  if (Number(info.position) & POSITION_ATTACK) {
    const key = find(/Attack Position monsters you control cannot attack/i);
    if (key)
      return ATTACK_REASONS.attackPosition.replace(
        "{0}",
        info.relicName?.(key) || key,
      );
  } else if (!defenseAttacks) return ATTACK_REASONS.defense;
  if (!info.opponentMonsters) {
    const key = find(/cannot attack directly/i);
    if (key)
      return ATTACK_REASONS.noDirect.replace(
        "{0}",
        info.relicName?.(key) || key,
      );
  }
  // info.blockers: names of the face-up cards on the field whose text stops attacks (ATTACK_BLOCK_TEXT), which mobile.js lists.
  return (
    ATTACK_REASONS.generic +
    (info.blockers?.length
      ? ATTACK_REASONS.blockers.replace("{0}", info.blockers.join(", "))
      : "")
  );
}
