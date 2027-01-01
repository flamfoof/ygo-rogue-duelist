// Duels for the Mod Maker blocks of Dec 31, 2026 (more moments, places, limits and settings of their own).
// mod_block_cases.mjs gives the shared helpers and adds these to its cases.
import { TEST_CARD, M, R, I } from "./block_duel.mjs";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const DARK_MAGICIAN = 46986414; // Level 7 DARK Spellcaster
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend, 300/200
const POT = 55144522; // Normal Spell: draw 2
const SOLDIER = 5405694; // Ritual Monster, Level 8
const BLACK_LUSTER_RITUAL = 55761792; // Ritual Spell that names Black Luster Soldier
const LEVER = 900200002; // block_duel.mjs: the Spell that runs a case's event
const START = 8000;
const DRAW = { k: "draw", n: 1 };
const HAND = [TEST_CARD];
const has = (cards, code) => cards.some((card) => card.code === code);
const count = (cards, code) =>
  cards.filter((card) => card.code === code).length;
const at = (player, location, code) =>
  `Duel.GetMatchingGroup(Card.IsCode,${player},${location},0,nil,${code}):GetFirst()`;
const destroy = (player, code) =>
  `Duel.Destroy(${at(player, "LOCATION_MZONE", code)},REASON_EFFECT)`;
// Normal Summon a monster of the hand; null when the game does not offer it.
const normalSummon = (code) => (e, prompt) => {
  const index = prompt.summons.findIndex((card) => card.code === code);
  return index < 0
    ? null
    : { type: R.SELECT_IDLECMD, action: I.SELECT_SUMMON, index };
};
const battlePhase = () => ({
  type: R.SELECT_IDLECMD,
  action: I.TO_BP,
  index: 0,
});
const attack = (e, prompt) =>
  prompt.type === M.SELECT_BATTLECMD &&
  prompt.player === 0 &&
  prompt.attacks.length
    ? { type: R.SELECT_BATTLECMD, action: 1, index: 0 }
    : null;

export const newCases = ({ moment, cost, act, always }) => [
  ...moment(
    { k: "card_moved", zone: "hand", to: "grave", kind: "monster" },
    `Duel.SendtoGrave(${at(0, "LOCATION_HAND", KURIBOH)},REASON_EFFECT)`,
    {
      board: { you: { hand: [KURIBOH], monsters: [CELTIC] } },
      never: destroy(0, CELTIC),
    },
  ),
  ...moment(
    { k: "card_moved", side: "opp", zone: "gy", to: "banish" },
    `Duel.Remove(${at(1, "LOCATION_GRAVE", CELTIC)},POS_FACEUP,REASON_EFFECT)`,
    {
      board: { you: { gy: [KURIBOH] }, opponent: { gy: [CELTIC] } },
      never: `Duel.Remove(${at(0, "LOCATION_GRAVE", KURIBOH)},POS_FACEUP,REASON_EFFECT)`,
    },
  ),
  ...moment(
    { k: "card_moved", zone: "gy", to: "summon", kind: "monster" },
    `Duel.SpecialSummon(${at(0, "LOCATION_GRAVE", CELTIC)},0,0,0,false,false,POS_FACEUP)`,
    {
      board: { you: { gy: [CELTIC], hand: [KURIBOH] } },
      never: `Duel.SpecialSummon(${at(0, "LOCATION_HAND", KURIBOH)},0,0,0,false,false,POS_FACEUP)`,
    },
  ),
  ...moment(
    { k: "card_moved", zone: "deck", to: "hand" },
    `Duel.SendtoHand(Duel.GetDecktopGroup(0,1),nil,REASON_EFFECT)`,
    { never: "Duel.Draw(0,1,REASON_EFFECT)" },
  ),
  ...["NEGATED", "DISABLED"].flatMap((event) =>
    moment(
      { k: "activation_negated", kind: "spell" },
      `Duel.RaiseEvent(e:GetHandler(),EVENT_CHAIN_${event},e,0,0,0,1)`,
      {
        never: `Duel.RaiseEvent(e:GetHandler(),EVENT_CHAIN_${event},e,0,1,1,1)`,
      },
    ),
  ),
  {
    name: "effect_activated_of",
    slot: "m_main",
    effect: {
      conds: [{ k: "effect_activated_of", who: "you", kind: "spell" }],
      acts: [{ k: "recover", n: 700 }],
    },
    you: { monsters: [TEST_CARD], hand: [POT] },
    trigger: true,
    moves: [POT],
    expect: ({ after }) => after.you.lp === 8700,
  },
  ...moment(
    { k: "yours_destroys", by: "effect", kind: "spell" },
    destroy(1, CELTIC),
    {
      board: {
        you: { monsters: [KURIBOH] },
        opponent: { monsters: [CELTIC] },
      },
      never: destroy(0, KURIBOH),
    },
  ),
  {
    name: "yours_destroys by battle",
    slot: "m_main",
    effect: {
      conds: [{ k: "yours_destroys", by: "battle", race: "Dragon" }],
      acts: [{ k: "recover", n: 700 }],
    },
    you: { monsters: [BLUE_EYES, TEST_CARD] },
    opponent: { monsters: [CELTIC] },
    moves: [battlePhase],
    answer: attack,
    trigger: true,
    until: (e) => e.lp[0] > START,
    expect: ({ after }) => after.you.lp === 8700,
  },
  ...[
    ["attack", 8700],
    ["any", 8700],
    ["direct", START],
    ["facedown", START],
  ].map(([on, lp]) => ({
    name: `attack_declared_on ${on}`,
    slot: "m_main",
    effect: {
      conds: [{ k: "attack_declared_on", side: "you", on, race: "Dragon" }],
      acts: [{ k: "recover", n: 700 }],
    },
    you: { monsters: [BLUE_EYES, TEST_CARD] },
    opponent: { monsters: [CELTIC] },
    moves: [battlePhase],
    answer: attack,
    trigger: true,
    until: (e) => e.lp[1] < START || e.turn > 3,
    expect: ({ after }) => after.you.lp === lp,
  })),
  ...moment(
    { k: "flipped_up", side: "you", race: "Fiend" },
    `Duel.ChangePosition(${at(0, "LOCATION_MZONE", KURIBOH)},POS_FACEUP_ATTACK)`,
    {
      board: {
        you: { monsters: [CELTIC], hand: [KURIBOH] },
        lua: `local c=${at(0, "LOCATION_HAND", KURIBOH)} Duel.SpecialSummon(c,0,0,0,true,false,POS_FACEDOWN_DEFENSE)`,
      },
      never: `Duel.ChangePosition(${at(0, "LOCATION_MZONE", CELTIC)},POS_FACEUP_DEFENSE)`,
    },
  ),
  ...moment(
    { k: "lp_moves", who: "opp", what: "effect", n: 500 },
    "Duel.Damage(1,500,REASON_EFFECT)",
    { never: "Duel.Damage(1,400,REASON_EFFECT)" },
  ),
  ...moment(
    { k: "lp_moves", who: "opp", what: "gain", n: 500 },
    "Duel.Recover(1,500,REASON_EFFECT)",
    { never: "Duel.Damage(1,500,REASON_EFFECT)" },
  ),
  ...moment(
    { k: "cards_drawn", who: "opp", extra: true },
    "Duel.Draw(1,1,REASON_EFFECT)",
    { never: "Duel.Draw(0,1,REASON_EFFECT)" },
  ),
  cost(
    { k: "banish_from", zone: "hand", race: "Fiend" },
    { hand: [TEST_CARD, KURIBOH] },
    ({ after }) => has(after.you.banished, KURIBOH),
  ),
  cost(
    { k: "banish_from", zone: "field", n: 2, kind: "monster" },
    { monsters: [KURIBOH, CELTIC] },
    ({ after }) => after.you.banished.length === 2,
  ),
  {
    name: "skip_phases skips the opponent's next Battle Phase",
    ...act({ k: "skip_phases", phase: "battle" }),
    you: { hand: HAND, monsters: [KURIBOH] },
    opponent: { monsters: [BLUE_EYES] },
    until: (e) => e.turn >= 5,
    expect: ({ after }) =>
      after.you.lp === START && has(after.you.monsters, KURIBOH),
  },
  {
    name: "skip_phases skips your next Draw Phase",
    ...act({ k: "skip_phases", who: "you", phase: "draw" }),
    you: { hand: HAND },
    until: (e) => e.turn >= 5,
    expect: ({ before, after }) =>
      after.you.deck.length === before.you.deck.length,
  },
  {
    name: "trap_monster_custom",
    slot: "t_normal",
    ...act({
      k: "trap_monster_custom",
      mon_race: "Dragon",
      mon_attr: "FIRE",
      level: 6,
      atk: 2200,
      def: 700,
    }),
    you: { spells: [TEST_CARD] },
    expect: ({ after }) => {
      const monster = after.you.monsters.find((c) => c.code === TEST_CARD);
      return (
        monster?.attack === 2200 &&
        monster.defense === 700 &&
        monster.level === 6
      );
    },
  },
  ...[
    ["plus", 1900, 800],
    ["minus", 900, 0],
    ["set", 500, 500],
  ].map(([mode, celtic, kuriboh]) => ({
    name: `stats_of_chosen ${mode}`,
    ...act({ k: "stats_of_chosen", n: 2, mode, amount: 500 }),
    you: { hand: HAND, monsters: [CELTIC, KURIBOH] },
    answer: (e, prompt) =>
      prompt.type === M.SELECT_CARD && prompt.max === 2
        ? { type: R.SELECT_CARD, indicies: [0, 1] }
        : null,
    expect: ({ after }) =>
      after.you.monsters
        .map((card) => card.attack)
        .sort((a, b) => b - a)
        .join() === `${celtic},${kuriboh}`,
  })),
  {
    name: "target_attacks",
    ...act({ k: "target_attacks", n: 3 }),
    you: { hand: HAND, monsters: [CELTIC] },
    moves: ["activate", battlePhase],
    answer: attack,
    until: (e) => e.turn > 3,
    expect: ({ after }) => after.opp.lp === START - 3 * 1400,
  },
  {
    name: "target_cannot attack",
    ...act({ k: "target_cannot", side: "you", what: "attack" }),
    you: { hand: HAND, monsters: [CELTIC] },
    moves: ["activate", battlePhase],
    answer: attack,
    until: (e) => e.turn > 3,
    expect: ({ after }) => after.opp.lp === START,
  },
  // a Spell used afterwards asks the engine whether the monster still can
  ...Object.entries({
    tribute: ":IsReleasable()",
    effects: ":IsHasEffect(EFFECT_CANNOT_TRIGGER)==nil",
  }).map(([what, still]) => ({
    name: `target_cannot ${what}`,
    ...act({ k: "target_cannot", side: "you", what }),
    you: { hand: HAND, monsters: [CELTIC] },
    event: `Duel.SetLP(1,${at(0, "LOCATION_MZONE", CELTIC)}${still} and 5000 or 4000)`,
    moves: ["activate", LEVER],
    expect: ({ after }) => after.opp.lp === 4000,
  })),
  {
    name: "target_cannot position",
    ...act({ k: "target_cannot", side: "you", what: "position" }),
    you: { hand: HAND, monsters: [CELTIC] },
    expect: ({ before, prompts, e }) =>
      Boolean(before) &&
      prompts[0].pos_changes.length === 1 &&
      e.pending.pos_changes.length === 0,
  },
  {
    name: "summon_to_opponent",
    ...act({
      k: "summon_to_opponent",
      zone: "hand",
      race: "Fiend",
      position: "defense",
    }),
    you: { hand: [TEST_CARD, KURIBOH] },
    expect: ({ after }) => has(after.opp.monsters, KURIBOH),
  },
  {
    name: "summon_ignoring",
    ...act({ k: "summon_ignoring", zone: "hand", frame: "ritual" }),
    you: { hand: [TEST_CARD, SOLDIER] },
    expect: ({ after }) => has(after.you.monsters, SOLDIER),
  },
  {
    name: "reorder_deck_top",
    ...act({ k: "reorder_deck_top", n: 3 }),
    you: { hand: HAND },
    expect: ({ prompts, before, after }) =>
      prompts.some((p) => p.type === M.SORT_CARD && p.player === 0) &&
      after.opp.deck.length === before.opp.deck.length,
  },
  {
    name: "lp_becomes",
    ...act({ k: "lp_becomes", who: "opp", n: 1234 }),
    you: { hand: HAND },
    expect: ({ after }) => after.opp.lp === 1234,
  },
  {
    name: "lp_per_card deals damage",
    ...act({ k: "lp_per_card", n: 300, kind: "monster" }),
    you: { hand: HAND, gy: [CELTIC, KURIBOH, POT] },
    expect: ({ after }) => after.opp.lp === START - 600,
  },
  {
    name: "lp_per_card gains LP",
    ...act({ k: "lp_per_card", what: "gain", n: 300, zone: "mzone" }),
    you: { hand: HAND, monsters: [CELTIC] },
    expect: ({ after }) => after.you.lp === START + 300,
  },
  {
    name: "banish_deck_top",
    ...act({ k: "banish_deck_top", n: 3 }),
    you: { hand: HAND },
    expect: ({ after }) => after.opp.banished.length === 3,
  },
  {
    name: "search_mentioning",
    ...act({
      k: "search_mentioning",
      card_code: SOLDIER,
      card_name: "Black Luster Soldier",
      zone: "gy",
    }),
    you: { hand: HAND, gy: [POT, BLACK_LUSTER_RITUAL] },
    expect: ({ after }) => has(after.you.hand, BLACK_LUSTER_RITUAL),
  },
  ...[
    ["Dragon", true],
    ["Warrior", false],
  ].map(([race, summoned]) => ({
    name: `no_summons_of ${race}`,
    slot: "m_main",
    effects: [
      always({ k: "no_summons_of", who: "you", summon: "normal", race }),
    ],
    you: { monsters: [TEST_CARD], hand: [CELTIC] },
    moves: [normalSummon(CELTIC)],
    expect: ({ after }) => has(after.you.monsters, CELTIC) === summoned,
  })),
  {
    name: "no_summons_of stops Special Summons",
    slot: "m_main",
    effects: [
      always({ k: "no_summons_of", who: "both", race: "Warrior" }),
      { acts: [{ k: "revive" }] },
    ],
    you: { monsters: [TEST_CARD], gy: [CELTIC] },
    expect: (r) => !r.offered,
  },
  ...[
    ["spell", 0],
    ["trap", 2],
  ].map(([kind, drawn]) => ({
    name: `no_activations_of ${kind}`,
    slot: "m_main",
    effects: [always({ k: "no_activations_of", who: "you", kind })],
    you: { monsters: [TEST_CARD], hand: [POT] },
    moves: [POT],
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length === drawn,
  })),
  ...[
    ["Spellcaster", true],
    ["Dragon", false],
  ].map(([race, summoned]) => ({
    name: `normal_summon_free ${race}`,
    slot: "m_main",
    effects: [always({ k: "normal_summon_free", race })],
    you: { monsters: [TEST_CARD], hand: [DARK_MAGICIAN] },
    moves: [normalSummon(DARK_MAGICIAN)],
    expect: ({ after }) => has(after.you.monsters, DARK_MAGICIAN) === summoned,
  })),
  {
    name: "normal_summons_per_turn",
    slot: "m_main",
    effects: [always({ k: "normal_summons_per_turn", n: 2 })],
    you: { monsters: [TEST_CARD], hand: [KURIBOH, KURIBOH, KURIBOH] },
    moves: Array(3).fill(normalSummon(KURIBOH)),
    expect: ({ after }) => count(after.you.monsters, KURIBOH) === 2,
  },
  {
    name: "gy_to_banish",
    slot: "m_main",
    effects: [always({ k: "gy_to_banish", who: "you", kind: "monster" })],
    you: { monsters: [TEST_CARD, CELTIC] },
    event: destroy(0, CELTIC),
    expect: ({ after }) =>
      has(after.you.banished, CELTIC) && after.you.gy.length === 1,
  },
  ...[
    ["effect", true],
    ["battle", false],
  ].map(([from, kept]) => ({
    name: `cards_protected from ${from}`,
    slot: "m_main",
    effects: [always({ k: "cards_protected", from, race: "Warrior" })],
    you: { monsters: [TEST_CARD, CELTIC] },
    event: destroy(0, CELTIC),
    expect: ({ after }) => has(after.you.monsters, CELTIC) === kept,
  })),
  {
    name: "cards_protected from attack",
    slot: "m_main",
    effects: [
      always({ k: "cards_protected", from: "attack", race: "Warrior" }),
    ],
    you: { monsters: [TEST_CARD, CELTIC] },
    opponent: { monsters: [CELTIC] },
    event: `Duel.SetLP(1,${at(1, "LOCATION_MZONE", CELTIC)}:GetAttackableTarget():IsContains(${at(0, "LOCATION_MZONE", CELTIC)}) and 5000 or 4000)`,
    expect: ({ after }) => after.opp.lp === 4000,
  },
  {
    // the card is your opponent's here: your Spell can target it, but not the Warrior it protects
    name: "cards_protected from target",
    slot: "m_main",
    effects: [
      always({ k: "cards_protected", from: "target", race: "Warrior" }),
    ],
    opponent: { monsters: [TEST_CARD, CELTIC, KURIBOH] },
    event: `local function can(code) return Duel.IsExistingTarget(Card.IsCode,0,0,LOCATION_MZONE,1,nil,code) end
      Duel.SetLP(1,can(${KURIBOH}) and not can(${CELTIC}) and 4000 or 5000)`,
    expect: ({ after }) => after.opp.lp === 4000,
  },
  {
    name: "must_summoned_by",
    slot: "m_main",
    effects: [
      always({
        k: "must_summoned_by",
        card_code: POT,
        card_name: "Pot of Greed",
      }),
    ],
    you: { hand: [TEST_CARD, POT, BLACK_LUSTER_RITUAL] },
    moves: [normalSummon(TEST_CARD)],
    lua: `local c=${at(0, "LOCATION_HAND", TEST_CARD)}
      local function by(spell) return c:IsCanBeSpecialSummoned(spell:GetActivateEffect(),0,0,false,true) end
      local fits=by(${at(0, "LOCATION_HAND", POT)})
      local other=by(${at(0, "LOCATION_HAND", BLACK_LUSTER_RITUAL)})
      Duel.SetLP(1,fits and not other and 4000 or 5000)`,
    expect: ({ after }) =>
      after.opp.lp === 4000 && has(after.you.hand, TEST_CARD),
  },
];
