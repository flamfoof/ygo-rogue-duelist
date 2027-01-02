// CPU rules learned from player replays (1,000 on Dec 14, the last 10,000 and 100,000 on Dec 25, 10,000 on Dec 29): what
// players do differently from the CPU in the same position. Each rule can be switched per seat for the ON/OFF deck sims:
// e.cpuReviewRules[name]=[seat0,seat1] (or true/false for both seats); otherwise its default below applies. A rule is on
// when the CPU won as often or more often with it in those sims. e.ruleFired?.(name,p) lets a sim count how often one acts.
// A rule is on or off for both seats, or [player seat, opponent seat].
const PLAYER_SEAT_ONLY = [true, false];
export const HUMAN_RULES = {
  lockTrapHold: true,
  endPhaseRemoval: false,
  stallTrapHold: false,
  equipHold: false,
  rebornHold: true,
  probeOrder: true,
  drawbackLast: true,
  swordsFirst: true,
  trunadeHold: true,
  ownDrawRemoval: true,
  heartHold: true,
  reloadStuckHand: true,
  ownDrawHold: true,
  theirDrawHold: true,
  librarySet: true,
  relinquishedAttack: true,
  unitedAlone: true,
  fieldFirst: true,
  handDrawHold: true,
  raigekiHold: true,
  dusterOne: true,
  bluffSet: true,
  // Review of 1,000 player decks (Dec 31): on when the CPU plays the player's seat, where they were measured. CPU opponents
  // gained nothing from them.
  flipFirst: PLAYER_SEAT_ONLY,
  reaperDirect: PLAYER_SEAT_ONLY,
  safeAttacker: PLAYER_SEAT_ONLY,
};
export function humanRule(e, p, name) {
  const forSeat = (v) => (Array.isArray(v) ? v[p] : v);
  return !!(forSeat(e?.cpuReviewRules?.[name]) ?? forSeat(HUMAN_RULES[name]));
}
export const ruleFired = (e, name, p) => {
  e?.ruleFired?.(name, p);
};

const PH_BATTLE_FIRST = 0x08,
  PH_BATTLE_LAST = 0x80,
  PH_MAIN1 = 0x04,
  PH_END = 0x200;
// Monster-locking traps. Players fire them in the opponent's Battle Phase (4 of 7) or Main Phase 1 (3), never on their own
// turn; the CPU fired them at the first open window of either turn (Spellbinding Circle: 550 windows in 12 Duels, 85 of
// them at the start of its own Battle Phase, where locking their monster does nothing).
const LOCK_TRAPS = new Set([
  "Spellbinding Circle",
  "Nightmare Wheel",
  "Shadow Spell",
]);
// Stall and battle traps the CPU flipped in the opponent's Draw, Standby or Main Phase 1; players wait for the Battle Phase
// (Gravity Bind, Phoenix Wing Wind Blast, Interdimensional Matter Transporter, Scapegoat) or later (Secret Barrel counts
// the cards they have then).
const STALL_TRAPS = new Set([
  "Gravity Bind",
  "Phoenix Wing Wind Blast",
  "Interdimensional Matter Transporter",
  "Scapegoat",
  "Secret Barrel",
]);
const END_REMOVAL = new Set(["Mystical Space Typhoon", "Dust Tornado"]);
// Set cards the CPU flipped at the first open window of its own turn, in the Draw or Standby Phase (last 100,000 replays:
// Poison of the Old Man 559 of 576 times). Players almost never do: in Main Phase 1 the card of the turn is known.
const OWN_DRAW_HELD = new Set([
  "Poison of the Old Man",
  "Magical Dimension",
  "Reckless Greed",
  "Graceful Dice",
  "Call of the Haunted",
  "Just Desserts",
  "Phoenix Wing Wind Blast",
  "Raigeki Break",
  "Compulsory Evacuation Device",
  "Book of Moon",
  "Gravity Bind",
  "Secret Barrel",
]);
// The same on the opponent's turn: players wait at least for their Main Phase 1, when there is more to answer.
const THEIR_DRAW_HELD = new Set([
  "Dust Tornado",
  "Mystical Space Typhoon",
  "Reckless Greed",
  "Jar of Greed",
  "Magical Dimension",
  "Poison of the Old Man",
  "Phoenix Wing Wind Blast",
  "Raigeki Break",
  "Compulsory Evacuation Device",
  "Secret Barrel",
]);

// True when a timing rule holds this activation for a later window. Only open windows are held: an answer to a link on
// the chain (their removal on our Set card, their Spell) goes through as before.
export function humanTimingHold(e, p, c, n, faceUp, L) {
  if (!e || (e.activeChain || []).some((link) => !link.inactive)) return false;
  const ours = e.player === p,
    battle = e.phase >= PH_BATTLE_FIRST && e.phase <= PH_BATTLE_LAST;
  if (
    LOCK_TRAPS.has(n) &&
    c.location === L.SZONE &&
    !faceUp &&
    humanRule(e, p, "lockTrapHold")
  ) {
    if (ours || !battle) {
      ruleFired(e, "lockTrapHold", p);
      return true;
    }
    return false;
  }
  if (
    STALL_TRAPS.has(n) &&
    c.location === L.SZONE &&
    !faceUp &&
    humanRule(e, p, "stallTrapHold")
  ) {
    if (ours || !(battle || (e.phase === PH_END && n !== "Gravity Bind"))) {
      ruleFired(e, "stallTrapHold", p);
      return true;
    }
    return false;
  }
  // Mystical Space Typhoon / Dust Tornado: players fire them at the opponent's End Phase (28 of 54 Dust Tornados), when a
  // card Set that turn can no longer be activated in answer; the CPU fired at their Draw Phase or Main Phase 1. On our own
  // turn nothing is gained by firing in the Draw or Standby Phase instead of Main Phase 1.
  if (END_REMOVAL.has(n) && humanRule(e, p, "endPhaseRemoval")) {
    if ((!ours && e.phase !== PH_END) || (ours && e.phase < PH_MAIN1)) {
      ruleFired(e, "endPhaseRemoval", p);
      return true;
    }
  }
  // Only the second half of that rule (last 10,000 replays): on our own turn a Set one waits for Main Phase 1, with the
  // card of the turn drawn. The CPU fired it in its own Draw Phase in two of three cases, players almost never.
  if (
    END_REMOVAL.has(n) &&
    ours &&
    e.phase < PH_MAIN1 &&
    humanRule(e, p, "ownDrawRemoval")
  ) {
    ruleFired(e, "ownDrawRemoval", p);
    return true;
  }
  // The same Quick-Play Spells from the hand (last 10,000 replays, Dec 29): the CPU played Poison of the Old Man and Magical
  // Dimension before the card of the turn was drawn, players in Main Phase 1.
  if (
    ours &&
    e.phase < PH_MAIN1 &&
    c.location === L.HAND &&
    OWN_DRAW_HELD.has(n) &&
    humanRule(e, p, "handDrawHold")
  ) {
    ruleFired(e, "handDrawHold", p);
    return true;
  }
  if (e.phase < PH_MAIN1 && c.location === L.SZONE && !faceUp) {
    const rule = ours ? "ownDrawHold" : "theirDrawHold";
    if (
      (ours ? OWN_DRAW_HELD : THEIR_DRAW_HELD).has(n) &&
      humanRule(e, p, rule)
    ) {
      ruleFired(e, rule, p);
      return true;
    }
  }
  return false;
}

const POS_FACEUP = 0x5;
const MAX_FREE_LEVEL = 4; // no Tribute needed
const MIN_LEAD_ATTACK = 1000; // a weaker monster than this is no attacker to send ahead

// Attackers with a price for attacking: turned to Defense Position (Goblin Attack Force, Giant Orc) or half our LP on a
// coin (Jirai Gumo).
const PAYS_TO_ATTACK =
  /if this card attacks[^.]*(?:changed? to|is changed)[^.]*Defense Position|declares an attack: Toss a coin/i;
// Players bring those out last: another attacker that also wins its battle goes first.
// options: every monster worth summoning now, strongest first (asked for only when the chosen one pays to attack).
export function drawbackLast(e, p, smart, { options, chosen, threat }) {
  if (!humanRule(e, p, "drawbackLast") || !chosen) return chosen;
  const pays = (x) => PAYS_TO_ATTACK.test(e.cards.get(x.c.code)?.desc || "");
  if (!pays(chosen)) return chosen;
  const other = options().find(
    (x) =>
      !pays(x) &&
      (e.data[x.c.code]?.level || 0) <= MAX_FREE_LEVEL &&
      smart.projectedAttack(x.c) > Math.max(threat, MIN_LEAD_ATTACK),
  );
  if (!other) return chosen;
  ruleFired(e, "drawbackLast", p);
  return other;
}

// Relinquished comes out in Attack Position when it can take a monster worth attacking with this turn (last 100,000 replays:
// players almost always). In Defense Position it cannot be turned before the Battle Phase.
const RELINQUISHED = "Relinquished";
export function relinquishedAttack(e, p, code, { enemy, effectsOn }) {
  if (
    e.name(code) !== RELINQUISHED ||
    e.player !== p ||
    e.phase !== PH_MAIN1 ||
    !effectsOn ||
    !enemy.some(
      (c) => c.position & POS_FACEUP && (c.attack || 0) >= MIN_LEAD_ATTACK,
    ) ||
    !humanRule(e, p, "relinquishedAttack")
  )
    return null;
  ruleFired(e, "relinquishedAttack", p);
  return true;
}

// Giant Trunade waits for a push (last 10,000 replays): players had about twice the ATK on the field and the opponent
// under 5000 LP when they cast it; the CPU returned the Set cards with a weaker board and lost the card for nothing.
export function trunadeHold(e, p, L) {
  if (!humanRule(e, p, "trunadeHold") || e.player !== p) return false;
  const total = (side) =>
    e
      .query(side, L.MZONE)
      .reduce(
        (sum, c) =>
          sum + (c && c.position & POS_FACEUP ? Math.max(0, c.attack || 0) : 0),
        0,
      );
  const ours = total(p);
  if (ours > 0 && ours > total(1 - p)) return false;
  ruleFired(e, "trunadeHold", p);
  return true;
}

// Change of Heart waits for an attacker of ours to follow it (last 10,000 replays): players cast it with twice the ATK on
// the field the CPU had. Alone, the borrowed monster only trades one hit for the card. paysOff: it wins the Duel or pays for
// a Tribute Summon this turn, so there is nothing to wait for.
export function heartHold(e, p, own, paysOff) {
  if (!humanRule(e, p, "heartHold") || paysOff) return false;
  if (own.some((c) => c.position & POS_FACEUP && (c.attack || 0) > 0))
    return false;
  ruleFired(e, "heartHold", p);
  return true;
}

// Attack order into an empty field with Set back-row (last 10,000 replays): players send the weakest attacker first, so a
// Set Trap takes that one. attackers: [{i, power}] that may attack directly. Returns the attack index, or -1.
export function probeOrderPick(e, p, { attackers, theirBack, chosen }) {
  if (!humanRule(e, p, "probeOrder") || attackers.length < 2) return -1;
  if (!theirBack.some((c) => c && !(c.position & POS_FACEUP))) return -1;
  const first = attackers.reduce((a, b) => (b.power < a.power ? b : a));
  if (first.i === chosen) return -1;
  ruleFired(e, "probeOrder", p);
  return first.i;
}

// Index in `sets` to Set the monster chosen for a Normal Summon instead, or -1 (Royal Magical Library only).
const LIBRARY = "Royal Magical Library";
export function librarySetIndex(e, p, chosen, sets) {
  if (!chosen || e.name(chosen.code) !== LIBRARY) return -1;
  const index = sets.findIndex((c) => c.code === chosen.code);
  if (index < 0 || !humanRule(e, p, "librarySet")) return -1;
  ruleFired(e, "librarySet", p);
  return index;
}

// The rules below come from the 10,000 replays of Dec 29.

// Spells players Set as a bluff when they cannot use them now. A Set Normal Spell can still be activated later.
const BLUFF_CARDS = new Set([
  "De-Spell",
  "Remove Trap",
  "Terraforming",
  "Salvage",
  "Foolish Burial",
]);
// Only a spare copy of these: the combo planner needs one in the hand.
const SPARE_BLUFFS = new Set(["Polymerization", "Last Will"]);
// Index in `sets` of a Spell to Set as a bluff while we have no Set Spell or Trap, or -1.
export function bluffSetIndex(e, p, sets, L) {
  const names = sets.map((c) => e.name(c.code));
  const spare = (name) =>
    SPARE_BLUFFS.has(name) && names.indexOf(name) !== names.lastIndexOf(name);
  const index = names.findIndex((name) => BLUFF_CARDS.has(name) || spare(name));
  if (
    index < 0 ||
    e.query(p, L.SZONE).some((c) => c && !(c.position & POS_FACEUP)) ||
    !humanRule(e, p, "bluffSet")
  )
    return -1;
  ruleFired(e, "bluffSet", p);
  return index;
}

// The rules below come from the review of 1,000 player decks (Dec 31), where the CPU played the decks of recorded Duels.

// Flip monsters that remove a monster when flipped, and those that use their Flip effect turn after turn. Players Set
// Man-Eater Bug in 85% of the Duels they drew it and Gravekeeper's Spy in 74%, the CPU in 40% and 47%: it Summoned a plain
// attacker instead, turn after turn, while a monster it could not beat attacked.
const FLIP_FIRST = new Set([
  "Man-Eater Bug",
  "Old Vindictive Magician",
  "Penguin Soldier",
  "Hane-Hane",
  "Gravekeeper's Guard",
  "Gravekeeper's Spy",
  "Swarm of Scarabs",
  "Swarm of Locusts",
  "Stealth Bird",
  "Des Koala",
  "Medusa Worm",
]);
// Index in `sets` of a Flip monster to Set instead of Normal Summoning `chosen`, or -1: `chosen` beats none of their monsters,
// or nobody can attack yet.
export function flipFirstIndex(e, p, smart, { chosen, sets, enemy, threat }) {
  const index = sets.findIndex((c) => FLIP_FIRST.has(e.name(c.code)));
  if (index < 0 || !chosen || !smart.effectsEnabled(p)) return -1;
  const waits = enemy.length
    ? smart.projectedAttack(chosen) <= threat
    : smart.openingTurn;
  if (!waits || !humanRule(e, p, "flipFirst")) return -1;
  ruleFired(e, "flipFirst", p);
  return index;
}

// True when `attacker` should not attack into their Set cards because Magic Cylinder would finish us, and another of our
// monsters with less ATK than our Life Points (`others`) can make an attack that wins.
export function riskyAttacker(e, p, { attack, others }) {
  if (attack < e.lp[p] || !others.some((atk) => atk < e.lp[p])) return false;
  if (!humanRule(e, p, "safeAttacker")) return false;
  ruleFired(e, "safeAttacker", p);
  return true;
}

// Before the attacks, Raigeki stays in hand against one or two monsters our best attacker beats anyway: players leading like
// that cast it in 42% of their turns, the CPU in 66%. beaten(c): whether an attack of ours destroys it;
// winsNow(): the wipe wins the Duel.
const RAIGEKI_CROWD = 3;
export function raigekiHold(e, p, targets, { beaten, winsNow }) {
  if (
    e.player !== p ||
    e.phase !== PH_MAIN1 ||
    targets.length >= RAIGEKI_CROWD ||
    !targets.every(beaten) ||
    winsNow() ||
    !humanRule(e, p, "raigekiHold")
  )
    return false;
  ruleFired(e, "raigekiHold", p);
  return true;
}

// Harpie's Feather Duster on a single card of theirs when our attacks behind it are worth it: players took it in 59% of those
// turns, the CPU in 38%. damage(): what our attacks can deal this turn.
const DUSTER_PUSH_DAMAGE = 2000;
export function dusterOpensAttack(e, p, damage) {
  if (
    e.phase !== PH_MAIN1 ||
    !humanRule(e, p, "dusterOne") ||
    damage() < DUSTER_PUSH_DAMAGE
  )
    return false;
  ruleFired(e, "dusterOne", p);
  return true;
}
