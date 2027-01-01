// The settings sweep of the Mod Maker blocks (Dec 26): a duel for each setting value of data/mod-blocks.json that
// mod_block_cases.mjs leaves at one value, so every choice a mod author can make is played once in the engine. Each case
// also names words its card text must say (`says`), so the text and what the card does are checked together.
// mod_block_settings.test.mjs plays them; block_duel.mjs explains the fields.
import { TEST_CARD, M, R, I } from "./block_duel.mjs";
import { B } from "../../../android/web/src/engine/duel.js";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const DARK_MAGICIAN = 46986414; // Level 7 DARK Spellcaster, 2500/2100
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend, 300/200
const POT = 55144522; // Normal Spell: draw 2
const TYPHOON = 5318639; // Quick-Play Spell
const MIRROR_FORCE = 44095762; // Normal Trap
const JAR_OF_GREED = 83968380; // Normal Trap: draw 1
const PENDANT = 65169794; // Equip Spell, +500 ATK
const MESSENGER = 44656491; // Continuous Spell
const NECROVALLEY = 47355498; // Field Spell
const SOLDIER = 5405694; // Ritual Monster, Level 8
const SPELL_COUNTER = 0x1;
const BUSHIDO_COUNTER = 0x3;
const START_LP = 8000;

const DRAW = { k: "draw", n: 1 };
const GAIN = { k: "recover", n: 1000 };
const MOMENT_GAIN = { k: "recover", n: 700 };
const ONLY_CELTIC = { names: ["Celtic Guardian"], codes: [CELTIC] };
const HAND = [TEST_CARD];
const codes = (cards) => cards.map((card) => card.code);
const count = (cards, code) => codes(cards).filter((c) => c === code).length;
const has = (cards, code) => count(cards, code) > 0;
const find = (cards, code) => cards.find((card) => card.code === code);
const drew = ({ before, after }) =>
  after.you.deck.length < before.you.deck.length;
const act = (piece, more = {}) => ({ effect: { acts: [piece], ...more } });
const firstCode = (player, location, code) =>
  `Duel.GetMatchingGroup(Card.IsCode,${player},${location},0,nil,${code}):GetFirst()`;
const toDeckTop = (code) =>
  `Duel.MoveSequence(${firstCode(0, "LOCATION_DECK", code)},SEQ_DECKTOP)`;
const first = (player, location) =>
  `Duel.GetMatchingGroup(function(c) return not c:IsCode(${TEST_CARD}) end,${player},${location},0,nil):GetFirst()`;
const named = (name, piece) => `${piece.k} [${name}]`;

// A condition block on a board where it holds and on one where it does not.
const condition = (setting, piece, says, yes, no) => [
  {
    name: named(`${setting}, holds`, piece),
    effect: { conds: [piece], acts: [DRAW] },
    says,
    ...yes,
    you: { hand: HAND, ...yes.you },
    expect: (r) => r.offered && drew(r),
  },
  {
    name: named(`${setting}, does not hold`, piece),
    effect: { conds: [piece], acts: [DRAW] },
    says,
    ...no,
    you: { hand: HAND, ...no.you },
    expect: (r) => !r.offered,
  },
];
// A moment block on a monster: a Spell's Lua causes the event (or another one), and the monster gains 700 LP.
const moment = (setting, piece, says, event, { board = {}, never } = {}) => {
  const one = {
    slot: "m_main",
    effect: { conds: [piece], acts: [MOMENT_GAIN] },
    says,
    trigger: true,
    ...board,
    you: {
      ...board.you,
      monsters: [TEST_CARD, ...(board.you?.monsters || [])],
    },
  };
  const gained = ({ before, after }) => after.you.lp - before.you.lp === 700;
  const cases = [
    { ...one, name: named(`${setting}, seen`, piece), event, expect: gained },
  ];
  if (never)
    cases.push({
      ...one,
      name: named(`${setting}, another event ignored`, piece),
      event: never,
      expect: (r) => !gained(r),
    });
  return cases;
};
const cost = (setting, piece, says, you, expect) => ({
  name: named(setting, piece),
  effect: { costs: [piece], acts: [GAIN] },
  says,
  you: { hand: HAND, ...you },
  expect: (r) => r.offered && r.after.you.lp === START_LP + 1000 && expect(r),
});
const counters = (card) =>
  Object.values(card?.counters || {}).reduce(
    (sum, entry) => sum + (entry.count ?? entry),
    0,
  );

const CONDITIONS = [
  ...condition(
    "n=3",
    { k: "chain_link_min", n: 3 },
    "Chain Link 3 or higher",
    {
      slot: "s_quick",
      moves: [startChain(TYPHOON)],
      you: {
        hand: [TYPHOON, TYPHOON],
        spells: [TEST_CARD],
      },
      opponent: { spells: [MIRROR_FORCE, MIRROR_FORCE] },
      answer: (e, p) => holdUntilTurn3(e, p) || chainTestCardAt(3)(e, p),
    },
    {},
  ).map((one, i) => (i ? one : { ...one, expect: drew })),
  ...condition(
    "how=most",
    { k: "count_cards", how: "most", n: 1, zone: "mzone" },
    "you control at most 1 monster",
    { you: { monsters: [CELTIC] } },
    { you: { monsters: [CELTIC, CELTIC] } },
  ),
  ...condition(
    "side=opp",
    { k: "count_cards", n: 2, side: "opp", zone: "mzone" },
    "your opponent controls at least 2 monsters",
    { opponent: { monsters: [CELTIC, KURIBOH] } },
    { you: { monsters: [CELTIC, KURIBOH] }, opponent: { monsters: [CELTIC] } },
  ),
  ...condition(
    "side=both",
    { k: "count_cards", n: 2, side: "both", zone: "mzone" },
    "there are at least 2 monsters on the field",
    { you: { monsters: [CELTIC] }, opponent: { monsters: [CELTIC] } },
    { opponent: { monsters: [CELTIC] } },
  ),
  ...condition(
    "zone=st",
    { k: "count_cards", n: 1, zone: "st" },
    "in your Spell & Trap Zone",
    { you: { spells: [MIRROR_FORCE] } },
    { you: { monsters: [CELTIC] } },
  ),
  ...condition(
    "zone=hand",
    { k: "count_cards", how: "least", n: 4, zone: "hand" },
    "at least 4 cards in your hand",
    { you: { hand: [TEST_CARD, CELTIC, CELTIC, CELTIC] } },
    { you: { hand: [TEST_CARD, CELTIC] } },
  ),
  ...condition(
    "zone=banished",
    { k: "count_cards", n: 1, zone: "banished", ...ONLY_CELTIC },
    "among your banished cards",
    { you: { banished: [CELTIC] } },
    { you: { banished: [KURIBOH], gy: [CELTIC] } },
  ),
  ...condition(
    "zone=extra",
    { k: "count_cards", how: "exact", n: 0, zone: "extra" },
    "exactly 0 cards in your Extra Deck",
    {},
    { you: { hand: [TEST_CARD, 23995346] } }, // a Fusion Monster listed in the hand goes to the Extra Deck
  ),
  ...condition(
    "how=same",
    { k: "compare_cards", how: "same", zone: "gy" },
    "the same number of cards",
    { you: { gy: [CELTIC] }, opponent: { gy: [KURIBOH] } },
    { you: { gy: [CELTIC, CELTIC] }, opponent: { gy: [KURIBOH] } },
  ),
  ...condition(
    "how=more zone=hand",
    { k: "compare_cards", how: "more", zone: "hand" },
    "more cards in your hand than your opponent",
    { you: { hand: [TEST_CARD, CELTIC, CELTIC, CELTIC, CELTIC, CELTIC] } },
    { opponent: { hand: [CELTIC, CELTIC, CELTIC, CELTIC, CELTIC] } },
  ),
  ...condition(
    "what=name",
    { k: "different_cards", n: 2, what: "name", zone: "gy" },
    "2 or more cards with different names in your GY",
    { you: { gy: [CELTIC, KURIBOH] } },
    { you: { gy: [CELTIC, CELTIC] } },
  ),
  ...condition(
    "what=race",
    { k: "different_cards", n: 2, what: "race", zone: "gy" },
    "different Types",
    { you: { gy: [CELTIC, KURIBOH] } },
    { you: { gy: [CELTIC, CELTIC] } },
  ),
  ...condition(
    "what=level side=opp",
    { k: "different_cards", n: 2, what: "level", side: "opp", zone: "gy" },
    "different Levels in your opponent's GY",
    { opponent: { gy: [CELTIC, KURIBOH] } },
    { you: { gy: [CELTIC, KURIBOH] }, opponent: { gy: [KURIBOH] } },
  ),
  ...condition(
    "side=both",
    { k: "different_cards", n: 2, side: "both", zone: "gy" },
    "in either GY",
    { you: { gy: [CELTIC] }, opponent: { gy: [KURIBOH] } },
    { you: { gy: [CELTIC] }, opponent: { gy: [CELTIC] } },
  ),
  ...condition(
    "names",
    { k: "all_yours_are", ...ONLY_CELTIC },
    'all monsters you control are "Celtic Guardian"',
    { you: { monsters: [CELTIC, CELTIC] } },
    { you: { monsters: [CELTIC, KURIBOH] } },
  ),
  ...condition(
    "how=higher",
    { k: "total_stat", stat: "ATK", how: "higher" },
    "higher than the total ATK",
    { you: { monsters: [BLUE_EYES] }, opponent: { monsters: [CELTIC] } },
    { you: { monsters: [CELTIC] }, opponent: { monsters: [BLUE_EYES] } },
  ),
  ...condition(
    "stat=DEF how=least",
    { k: "total_stat", stat: "DEF", how: "least", n: 2400 },
    "the total DEF of all face-up monsters you control is 2400 or more",
    { you: { monsters: [CELTIC, CELTIC] } },
    { you: { monsters: [CELTIC] } },
  ),
  ...condition(
    "summon=normal",
    { k: "player_summoned_count", summon: "normal", n: 1 },
    "you Normal Summoned 1 or more monsters this turn",
    {
      you: { hand: [TEST_CARD, CELTIC] },
      moves: [summonCard(CELTIC), "activate"],
    },
    { you: { hand: [TEST_CARD, CELTIC] } },
  ),
  ...condition(
    "who=opp",
    { k: "player_summoned_count", who: "opp", summon: "special", n: 1 },
    "your opponent Special Summoned 1 or more monsters this turn",
    {
      opponent: { gy: [CELTIC] },
      lua: `Duel.SpecialSummon(${first(1, "LOCATION_GRAVE")},0,1,1,false,false,POS_FACEUP)`,
    },
    {
      you: { gy: [CELTIC] },
      lua: `Duel.SpecialSummon(${first(0, "LOCATION_GRAVE")},0,0,0,false,false,POS_FACEUP)`,
    },
  ),
  ...condition(
    "card=trap",
    { k: "activated_this_turn", card: "trap", n: 1 },
    "you activated 1 or more Trap Cards this turn",
    {
      you: { hand: HAND, spells: [JAR_OF_GREED] },
      moves: [JAR_OF_GREED, "activate"],
      answer: holdUntilTurn3,
    },
    { you: { hand: [TEST_CARD, POT] }, moves: [POT, "activate"] },
  ),
  ...condition(
    "who=opp",
    { k: "activated_this_turn", who: "opp", card: "spell", n: 1 },
    "your opponent activated 1 or more Spell Cards this turn",
    {},
    { you: { hand: [TEST_CARD, POT] }, moves: [POT, "activate"] },
  ).slice(1),
  ...condition(
    "by=battle",
    { k: "destroyed_this_turn", by: "battle" },
    "destroyed by battle this turn",
    {
      you: { monsters: [CELTIC] },
      opponent: { monsters: [BLUE_EYES] },
      moves: [toBattle, "activate"],
      answer: (e, p) => holdUntilTurn3(e, p) || attackOnce(e, p),
    },
    {
      you: { monsters: [CELTIC] },
      lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    },
  ),
  ...condition(
    "by=any",
    { k: "destroyed_this_turn" },
    "a monster you controlled was destroyed this turn",
    {
      you: { monsters: [CELTIC] },
      lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    },
    {
      opponent: { monsters: [CELTIC] },
      lua: `Duel.Destroy(${first(1, "LOCATION_MZONE")},REASON_EFFECT)`,
    },
  ),
];

const MOMENTS = [
  ...moment(
    "from=hand",
    { k: "returned_to_deck", from: "hand" },
    "If a card in the hand is returned to your Deck",
    `Duel.SendtoDeck(${first(0, "LOCATION_HAND")},nil,2,REASON_EFFECT)`,
    {
      board: { you: { gy: [CELTIC], hand: [KURIBOH] } },
      never: `Duel.SendtoDeck(${first(0, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    },
  ),
  ...moment(
    "from=field",
    { k: "returned_to_deck", from: "field" },
    "If a card on the field is returned to your Deck",
    `Duel.SendtoDeck(${first(0, "LOCATION_MZONE")},nil,2,REASON_EFFECT)`,
    {
      board: { you: { monsters: [CELTIC], gy: [KURIBOH] } },
      never: `Duel.SendtoDeck(${first(0, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    },
  ),
  ...moment(
    "who=opp",
    { k: "returned_to_deck", who: "opp" },
    "returned to your opponent's Deck",
    `Duel.SendtoDeck(${first(1, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    {
      board: { you: { gy: [CELTIC] }, opponent: { gy: [CELTIC] } },
      never: `Duel.SendtoDeck(${first(0, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    },
  ),
  ...moment(
    "who=any",
    { k: "returned_to_deck", who: "any" },
    "If a card is returned to the Deck",
    `Duel.SendtoDeck(${first(1, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    { board: { opponent: { gy: [CELTIC] } } },
  ),
  ...moment(
    "who=opp",
    { k: "control_changes", who: "opp" },
    "If your opponent takes control",
    `Duel.GetControl(${first(0, "LOCATION_MZONE")},1)`,
    {
      board: {
        you: { monsters: [CELTIC] },
        opponent: { monsters: [KURIBOH] },
      },
      never: `Duel.GetControl(${first(1, "LOCATION_MZONE")},0)`,
    },
  ),
  ...moment(
    "who=any",
    { k: "control_changes", who: "any" },
    "If a player takes control",
    `Duel.GetControl(${first(1, "LOCATION_MZONE")},0)`,
    { board: { opponent: { monsters: [KURIBOH] } } },
  ),
  ...moment(
    "to_pos=attack",
    { k: "position_changed", to_pos: "attack" },
    "is changed to Attack Position",
    `Duel.ChangePosition(${firstCode(0, "LOCATION_MZONE", CELTIC)},POS_FACEUP_ATTACK)`,
    {
      board: { you: { monsters_def: [CELTIC], monsters: [KURIBOH] } },
      never: `Duel.ChangePosition(${firstCode(0, "LOCATION_MZONE", KURIBOH)},POS_FACEUP_DEFENSE)`,
    },
  ),
  ...moment(
    "who=opp",
    { k: "position_changed", who: "opp" },
    "a monster your opponent controls is changed",
    `Duel.ChangePosition(${first(1, "LOCATION_MZONE")},POS_FACEUP_DEFENSE)`,
    {
      board: {
        you: { monsters: [CELTIC] },
        opponent: { monsters: [KURIBOH] },
      },
      never: `Duel.ChangePosition(${first(0, "LOCATION_MZONE")},POS_FACEUP_DEFENSE)`,
    },
  ),
  ...moment(
    "who=opp",
    { k: "searched_from_deck", who: "opp" },
    "to your opponent's hand, except by drawing it",
    `Duel.SendtoHand(${first(1, "LOCATION_DECK")},nil,REASON_EFFECT)`,
    {
      never: `Duel.SendtoHand(${first(0, "LOCATION_DECK")},nil,REASON_EFFECT)`,
    },
  ),
  ...moment(
    "who=any",
    { k: "searched_from_deck", who: "any" },
    "to a player's hand",
    `Duel.SendtoHand(${first(1, "LOCATION_DECK")},nil,REASON_EFFECT)`,
    { never: "Duel.Draw(1,1,REASON_EFFECT)" },
  ),
  ...moment(
    "who=opp",
    { k: "lp_paid", who: "opp", n: 300 },
    "If your opponent pays 300 or more LP",
    "Duel.PayLPCost(1,300)",
    { never: "Duel.PayLPCost(0,300)" },
  ),
  ...moment(
    "who=any",
    { k: "lp_paid", who: "any", n: 300 },
    "If a player pays 300 or more LP",
    "Duel.PayLPCost(1,300)",
  ),
  ...moment(
    "who=opp",
    { k: "rolled", who: "opp", what: "die" },
    "If your opponent rolled a die",
    "Duel.TossDice(1,1)",
    { never: "Duel.TossDice(0,1)" },
  ),
  ...[1, 6].map((result) => ({
    name: `rolled [result=${result}]`,
    slot: "m_main",
    effect: {
      conds: [{ k: "rolled", what: "die", result: String(result) }],
      acts: [MOMENT_GAIN],
    },
    says: `If you rolled a die and the result was ${result}`,
    event: `local v=Duel.TossDice(0,1) Duel.SetLP(1,v==${result} and 5000 or 4000)`,
    trigger: true,
    you: { monsters: [TEST_CARD] },
    expect: ({ after }) =>
      (after.you.lp === START_LP + 700) === (after.opp.lp === 5000),
  })),
  ...moment(
    "summon=ritual",
    { k: "used_as_material", summon: "ritual" },
    "material for your Ritual Summon",
    materialEvent("REASON_RITUAL"),
    {
      board: { you: { monsters: [CELTIC] } },
      never: materialEvent("REASON_FUSION"),
    },
  ),
  ...moment(
    "summon=any",
    { k: "used_as_material", summon: "any" },
    "material for your Fusion or Ritual Summon",
    materialEvent("REASON_RITUAL"),
    { board: { you: { monsters: [CELTIC] } } },
  ),
  ...moment(
    "who=opp counter=Bushido",
    { k: "counter_placed", counter: BUSHIDO_COUNTER, who: "opp" },
    "If a Bushido Counter is placed on a card your opponent controls",
    `local c=${first(1, "LOCATION_MZONE")} c:EnableCounterPermit(0x3) c:AddCounter(0x3,1)`,
    {
      board: { you: { monsters: [CELTIC] }, opponent: { monsters: [KURIBOH] } },
      never: `local c=${first(1, "LOCATION_MZONE")} c:EnableCounterPermit(0x1) c:AddCounter(0x1,1)`,
    },
  ),
  ...moment(
    "who=any",
    { k: "counter_placed", counter: SPELL_COUNTER },
    "If a Spell Counter is placed on a card on the field",
    `local c=${first(1, "LOCATION_MZONE")} c:EnableCounterPermit(0x1) c:AddCounter(0x1,1)`,
    { board: { opponent: { monsters: [KURIBOH] } } },
  ),
];

const COSTS = [
  cost(
    "n=2",
    { k: "reveal_cards", n: 2 },
    "Reveal 2 cards in your hand",
    { hand: [TEST_CARD, CELTIC, KURIBOH] },
    ({ after }) => has(after.you.hand, CELTIC) && has(after.you.hand, KURIBOH),
  ),
  cost(
    "other=on",
    { k: "return_yours", other: true },
    "Return 1 card you control to the hand",
    { monsters: [CELTIC] },
    ({ after }) => has(after.you.hand, CELTIC),
  ),
  {
    ...cost(
      "other=on, only this card",
      { k: "return_yours", other: true },
      "Return 1 card you control to the hand",
      {},
      () => true,
    ),
    slot: "m_main",
    you: { monsters: [TEST_CARD] },
    expect: (r) => !r.offered,
  },
  {
    ...cost(
      "other=off, this monster",
      { k: "send_yours", kind: "monster" },
      "Send 1 monster you control to the GY",
      {},
      ({ after }) => has(after.you.gy, TEST_CARD),
    ),
    slot: "m_main",
    you: { monsters: [TEST_CARD] },
  },
  cost(
    "n=2",
    { k: "send_yours", n: 2 },
    "Send 2 cards you control to the GY",
    { monsters: [CELTIC, KURIBOH] },
    ({ after }) => after.you.gy.length >= 3,
  ),
  cost(
    "n=2",
    { k: "send_from_deck", n: 2 },
    "Send 2 cards from your Deck to the GY",
    {},
    ({ before, after }) => after.you.gy.length - before.you.gy.length === 3,
  ),
  cost(
    "n=2",
    { k: "banished_to_gy", n: 2 },
    "Return 2 cards that are banished to the GY",
    { banished: [CELTIC, KURIBOH] },
    ({ after }) => !after.you.banished.length,
  ),
  cost(
    "to=decktop n=2",
    { k: "hand_to_deck", n: 2 },
    "Place 2 cards from your hand on top of your Deck",
    { hand: [TEST_CARD, CELTIC, KURIBOH] },
    ({ before, after }) => after.you.hand.length === before.you.hand.length - 3,
  ),
  cost(
    "n=2",
    { k: "yours_to_defense", n: 2 },
    "Change 2 monsters you control from Attack Position to Defense Position",
    { monsters: [CELTIC, KURIBOH] },
    ({ after }) => after.you.monsters.every((c) => c.position === 4),
  ),
  cost(
    "n=2 kind=monster",
    { k: "banish_cards", n: 2, kind: "monster" },
    "Banish 2 monsters from your GY",
    { gy: [CELTIC, KURIBOH, POT] },
    ({ after }) => after.you.banished.length === 2 && has(after.you.gy, POT),
  ),
  {
    name: "remove_counters_cost [on=field]",
    slot: "m_main",
    says: "Remove 1 Spell Counter from your side of the field",
    effects: [
      {
        acts: [{ k: "counters_on_all", side: "you", zone: "mzone" }],
        limits: [{ k: "opt" }],
      },
      {
        costs: [{ k: "remove_counters_cost", on: "field" }],
        acts: [DRAW],
      },
    ],
    moves: ["activate", "activate"],
    you: { monsters: [TEST_CARD, CELTIC] },
    expect: (r) => r.offered && drew(r),
  },
];

const FIELD = {
  you: { hand: HAND, monsters: [CELTIC] },
  opponent: { monsters: [BLUE_EYES], spells: [MIRROR_FORCE] },
};
const mine = (r) => find(r.after.you.monsters, CELTIC);
const theirs = (r) => find(r.after.opp.monsters, BLUE_EYES);
const onMine = { side: "you", race: "Warrior" };
const ACTIONS = [
  {
    name: "excavate_cards [get=summon rest=grave]",
    ...act({
      k: "excavate_cards",
      dig: 3,
      get: "summon",
      rest: "grave",
      ...ONLY_CELTIC,
    }),
    says: 'you can Special Summon 1 "Celtic Guardian" among them, also send the rest to the GY',
    you: { hand: HAND, deck: [CELTIC] },
    lua: toDeckTop(CELTIC),
    expect: ({ before, after }) =>
      has(after.you.monsters, CELTIC) &&
      after.you.gy.length - before.you.gy.length === 3,
  },
  {
    name: "excavate_cards [n=2 rest=shuffle]",
    ...act({ k: "excavate_cards", dig: 3, n: 2, rest: "shuffle" }),
    says: "add up to 2 cards among them to your hand, also shuffle the rest into your Deck",
    you: { hand: HAND },
    expect: ({ after }) => after.you.hand.length === 2,
  },
  {
    name: "excavate_until [get=hand rest=bottom]",
    ...act({ k: "excavate_until", ...ONLY_CELTIC }),
    says: 'until you excavate a "Celtic Guardian", add it to your hand',
    you: { hand: HAND, deck: [CELTIC] },
    expect: ({ after }) =>
      has(after.you.hand, CELTIC) &&
      codes(after.you.gy).join() === `${TEST_CARD}`,
  },
  {
    name: "excavate_until [rest=shuffle]",
    ...act({ k: "excavate_until", rest: "shuffle", ...ONLY_CELTIC }),
    says: "also shuffle the rest into your Deck",
    you: { hand: HAND, deck: [CELTIC] },
    expect: ({ after }) => has(after.you.hand, CELTIC),
  },
  {
    name: "draw_per_card [side=opp zone=gy]",
    ...act({ k: "draw_per_card", side: "opp", zone: "gy", n: 3 }),
    says: "for each card in your opponent's GY (max. 3)",
    you: { hand: HAND, gy: [CELTIC, CELTIC, CELTIC, CELTIC] },
    opponent: { gy: [KURIBOH, KURIBOH] },
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length === 2,
  },
  {
    name: "draw_per_card [side=both zone=hand]",
    ...act({ k: "draw_per_card", side: "both", zone: "hand", n: 20 }),
    says: "for each card in either hand",
    you: { hand: [TEST_CARD, CELTIC] },
    opponent: { hand: [KURIBOH, KURIBOH] },
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length ===
      before.opp.hand.length + before.you.hand.length - 1,
  },
  {
    name: "set_spell_traps [n=2 up_to zone=hand]",
    ...act({ k: "set_spell_traps", n: 2, up_to: true, zone: "hand" }),
    says: "Set up to 2 Spells/Traps from your hand",
    you: { hand: [TEST_CARD, MIRROR_FORCE] },
    expect: ({ after }) => has(after.you.spells, MIRROR_FORCE),
  },
  {
    name: "set_spell_traps [zone=banished]",
    ...act({ k: "set_spell_traps", zone: "banished" }),
    says: "from among your banished cards",
    you: { hand: HAND, banished: [MIRROR_FORCE] },
    expect: ({ after }) => has(after.you.spells, MIRROR_FORCE),
  },
  {
    name: "set_spell_traps [zone=deck_gy]",
    ...act({ k: "set_spell_traps", zone: "deck_gy", kind: "trap" }),
    says: "Set 1 Trap from your Deck or GY",
    you: { hand: HAND, gy: [MIRROR_FORCE] },
    expect: ({ after }) => has(after.you.spells, MIRROR_FORCE),
  },
  {
    name: "place_faceup [zone=hand]",
    ...act({ k: "place_faceup", zone: "hand" }),
    says: "from your hand face-up on your field",
    you: { hand: [TEST_CARD, MESSENGER] },
    expect: ({ after }) => find(after.you.spells, MESSENGER)?.position & 5,
  },
  {
    name: "place_faceup [zone=banished]",
    ...act({ k: "place_faceup", zone: "banished" }),
    says: "from among your banished cards face-up",
    you: { hand: HAND, banished: [NECROVALLEY] },
    expect: ({ after }) => has(after.you.spells, NECROVALLEY),
  },
  {
    name: "place_faceup [zone=deck_gy], nothing to place",
    ...act({ k: "place_faceup", zone: "deck_gy" }),
    says: "from your Deck or GY",
    you: { hand: HAND, gy: [POT] },
    expect: (r) => !r.offered,
  },
  {
    name: "equip_spell_from [zone=hand]",
    ...act({ k: "equip_spell_from", zone: "hand" }),
    says: "equip 1 Equip Spell from your hand to it",
    you: { hand: [TEST_CARD, PENDANT], monsters: [CELTIC] },
    expect: (r) => mine(r).attack === 1900,
  },
  {
    name: "equip_spell_from [zone=deck]",
    ...act({ k: "equip_spell_from" }),
    says: "equip 1 Equip Spell from your Deck to it",
    you: { hand: HAND, monsters: [CELTIC], deck: [PENDANT] },
    expect: (r) => mine(r).attack === 1900,
  },
  {
    name: "equip_monster_from [gain=amount amount=700]",
    ...act({ k: "equip_monster_from", amount: 700 }),
    says: "equip 1 monster your opponent controls to it, and it gains 700 ATK",
    ...FIELD,
    expect: (r) =>
      mine(r).attack === 2100 && has(r.after.you.spells, BLUE_EYES),
  },
  {
    name: "equip_monster_from [side=you zone=gy]",
    ...act({ k: "equip_monster_from", side: "you", zone: "gy" }),
    says: "equip 1 monster from your GY to it",
    you: { hand: HAND, monsters: [CELTIC], gy: [KURIBOH] },
    expect: (r) => mine(r).attack === 1900 && has(r.after.you.spells, KURIBOH),
  },
  {
    name: "target_level [mode=minus side=opp]",
    ...act({ k: "target_level", mode: "minus", amount: 3, side: "opp" }),
    says: "its Level is reduced by 3",
    ...FIELD,
    expect: (r) => theirs(r).level === 5,
  },
  {
    name: "target_level [mode=set duration=permanent]",
    ...act({ k: "target_level", amount: 2, duration: "permanent", ...onMine }),
    says: "its Level becomes 2.",
    you: FIELD.you,
    until: (e) => e.turn >= 5 && e.pending?.type === M.SELECT_IDLECMD,
    expect: (r) => mine(r).level === 2,
  },
  {
    name: "target_level [duration=end_phase] wears off",
    ...act({ k: "target_level", amount: 2, ...onMine }),
    says: "its Level becomes 2 until the end of this turn",
    you: FIELD.you,
    until: (e) => e.turn >= 5 && e.pending?.type === M.SELECT_IDLECMD,
    expect: (r) => mine(r).level === 4,
  },
  {
    name: "all_levels [mode=plus side=both]",
    ...act({ k: "all_levels", mode: "plus", amount: 1, side: "both" }),
    says: "The Levels of all face-up monsters on the field are increased by 1",
    ...FIELD,
    expect: (r) => mine(r).level === 5 && theirs(r).level === 9,
  },
  {
    name: "all_levels [mode=minus side=opp]",
    ...act({ k: "all_levels", mode: "minus", amount: 2, side: "opp" }),
    says: "your opponent controls are reduced by 2",
    ...FIELD,
    expect: (r) => mine(r).level === 4 && theirs(r).level === 6,
  },
  {
    name: "target_attribute [side=opp duration=opp_turn]",
    ...act({
      k: "target_attribute",
      new_attr: "DARK",
      side: "opp",
      duration: "opp_turn",
    }),
    you: { hand: HAND },
    opponent: { monsters_def: [BLUE_EYES] },
    says: "it becomes DARK until the end of your opponent's turn",
    until: (e) => e.turn >= 4 && e.pending?.type === M.SELECT_IDLECMD,
    expect: (r) => theirs(r).attribute === 32,
  },
  // durations on a card of the opponent: the engine counts turns from the changed card's controller
  ...[
    ["your_next_turn", 5, 2, "until the end of your next turn"],
    ["your_standby", 4, 2, "until your next Standby Phase"],
    ["your_standby", 5, 8, "until your next Standby Phase"],
    ["opp_turn", 5, 8, "until the end of your opponent's turn"],
  ].map(([duration, turn, level, says]) => ({
    name: `target_level [side=opp duration=${duration}], turn ${turn}`,
    ...act({ k: "target_level", amount: 2, side: "opp", duration }),
    says,
    you: { hand: HAND },
    opponent: { monsters_def: [BLUE_EYES] },
    until: (e) => e.turn >= turn && e.pending?.type === M.SELECT_IDLECMD,
    expect: (r) => r.after.turn === turn && theirs(r).level === level,
  })),
  {
    name: "target_type [new_race=Fiend side=opp]",
    ...act({ k: "target_type", new_race: "Fiend", side: "opp" }),
    says: "it becomes Fiend",
    ...FIELD,
    expect: (r) => String(theirs(r).race) === "8",
  },
  {
    name: "target_type [your choice]",
    ...act({ k: "target_type", ...onMine }),
    says: "it becomes the Type of your choice",
    ...FIELD,
    expect: (r) => String(mine(r).race) !== "1",
  },
  {
    name: "target_negate [side=both zone=mzone]",
    ...act({ k: "target_negate", side: "both", zone: "mzone" }),
    says: "Target 1 face-up monster on the field",
    you: { hand: HAND, monsters: [KURIBOH] },
    expect: (r) => r.offered,
  },
  {
    name: "target_protect [from=battle]",
    ...act({ k: "target_protect", from: "battle", kind: "monster" }),
    says: "it cannot be destroyed by battle until the end of this turn",
    you: FIELD.you,
    expect: (r) => r.offered && has(r.after.you.monsters, CELTIC),
  },
  {
    name: "target_protect [from=both], destroyed by an effect",
    effect: {
      acts: [
        { k: "target_protect", kind: "monster" },
        { k: "move_all", side: "you", zone: "mzone", to: "destroy" },
      ],
    },
    says: "cannot be destroyed by battle or card effects",
    you: FIELD.you,
    expect: ({ after }) => has(after.you.monsters, CELTIC),
  },
  {
    name: "target_protect [from=battle], destroyed by an effect",
    effect: {
      acts: [
        { k: "target_protect", from: "battle", kind: "monster" },
        { k: "move_all", side: "you", zone: "mzone", to: "destroy" },
      ],
    },
    says: "cannot be destroyed by battle",
    you: FIELD.you,
    expect: ({ after }) => !has(after.you.monsters, CELTIC),
  },
  {
    name: "target_unaffected [from=opp]",
    effect: { acts: [{ k: "target_unaffected", from: "opp" }] },
    says: "it is unaffected by your opponent's card effects",
    moves: ["activate", 53129443],
    you: { hand: [TEST_CARD, 53129443], monsters: [CELTIC] },
    opponent: { monsters: [BLUE_EYES] },
    expect: ({ after }) => !has(after.you.monsters, CELTIC),
  },
  {
    name: "target_move_zone [side=opp]",
    ...act({ k: "target_move_zone", side: "opp" }),
    says: "Target 1 monster your opponent controls; move it",
    ...FIELD,
    expect: ({ before, after }) =>
      before.opp.monsters[0].sequence !== after.opp.monsters[0].sequence,
  },
  ...[
    ["destroy", "gy"],
    ["banish", "banished"],
    ["deck", "deck"],
    ["grave", "gy"],
  ].map(([to, where]) => ({
    name: `column_of_this [to=${to}]`,
    slot: "m_main",
    effect: { acts: [{ k: "column_of_this", to }] },
    says: "all other cards in this card's column",
    you: { monsters: [TEST_CARD] },
    opponent: { monsters: [KURIBOH, KURIBOH, KURIBOH, KURIBOH, KURIBOH] },
    expect: ({ before, after }) =>
      after.opp.monsters.length === 4 &&
      count(after.opp[where], KURIBOH) ===
        count(before.opp[where], KURIBOH) + 1,
  })),
  {
    name: "column_of_target [side=both zone=field to=banish]",
    ...act({ k: "column_of_target", side: "both", to: "banish" }),
    says: "Target 1 card on the field; banish all other cards in its column",
    you: { hand: HAND, monsters: [CELTIC, CELTIC, CELTIC, CELTIC, CELTIC] },
    opponent: { monsters: [BLUE_EYES] },
    expect: ({ after }) =>
      after.you.banished.length + after.opp.banished.length >= 1,
  },
  {
    name: "column_of_target [zone=st to=hand]",
    ...act({ k: "column_of_target", zone: "st", to: "hand" }),
    says: "Target 1 card in your opponent's Spell & Trap Zone; return all other cards in its column to the hand",
    you: { hand: HAND },
    opponent: {
      monsters: [KURIBOH, KURIBOH, KURIBOH, KURIBOH, KURIBOH],
      spells: [MIRROR_FORCE],
    },
    expect: ({ after }) => has(after.opp.hand, KURIBOH),
  },
  {
    name: "ritual_summon_by_effect [zone=gy]",
    ...act({ k: "ritual_summon_by_effect", zone: "gy" }),
    says: "Ritual Summon 1 monster from your GY",
    you: { hand: [TEST_CARD, BLUE_EYES], gy: [SOLDIER] },
    expect: ({ after }) => has(after.you.monsters, SOLDIER),
  },
  {
    name: "ritual_summon_by_effect [zone=deck]",
    ...act({ k: "ritual_summon_by_effect", zone: "deck" }),
    says: "Ritual Summon 1 monster from your Deck",
    you: { hand: [TEST_CARD, BLUE_EYES], deck: [SOLDIER] },
    expect: ({ after }) => has(after.you.monsters, SOLDIER),
  },
  {
    name: "summon_total_level [how=most zone=hand]",
    ...act({ k: "summon_total_level", how: "most", total: 5 }),
    says: "whose total Levels are at most 5",
    you: { hand: [TEST_CARD, CELTIC, KURIBOH, BLUE_EYES] },
    expect: ({ after }) =>
      after.you.monsters.length >= 1 && !has(after.you.monsters, BLUE_EYES),
  },
  {
    name: "summon_total_level [zone=deck_gy]",
    ...act({ k: "summon_total_level", zone: "deck_gy", total: 5 }),
    says: "from your Deck or GY whose total Levels are exactly 5",
    you: { hand: HAND, gy: [CELTIC], deck: [KURIBOH] },
    expect: ({ after }) =>
      after.you.monsters.reduce((sum, c) => sum + c.level, 0) === 5 &&
      after.you.monsters.length >= 2,
  },
  {
    name: "summon_total_level [zone=banished], too few Levels",
    ...act({ k: "summon_total_level", zone: "banished", total: 8 }),
    says: "from among your banished cards",
    you: { hand: HAND, banished: [CELTIC] },
    expect: (r) => !r.offered,
  },
  {
    name: "counters_on_target [side=opp zone=st]",
    ...act({ k: "counters_on_target", side: "opp", zone: "st", n: 2 }),
    says: "Target 1 face-up card in your opponent's Spell & Trap Zone; place 2 Spell Counters on it",
    you: { hand: HAND },
    opponent: { spells_up: [MESSENGER] },
    expect: (r) => counters(find(r.after.opp.spells, MESSENGER)) === 2,
  },
  {
    name: "counters_on_all [side=you zone=mzone n=2]",
    ...act({ k: "counters_on_all", side: "you", zone: "mzone", n: 2 }),
    says: "Place 2 Spell Counters on each face-up monster you control",
    ...FIELD,
    expect: (r) => counters(mine(r)) === 2 && counters(theirs(r)) === 0,
  },
  {
    name: "counters_on_all [side=opp zone=st]",
    ...act({ k: "counters_on_all", side: "opp", zone: "st" }),
    says: "each face-up card in your opponent's Spell & Trap Zone",
    you: { hand: HAND, spells_up: [MESSENGER] },
    opponent: { spells_up: [MESSENGER] },
    expect: (r) =>
      counters(find(r.after.opp.spells, MESSENGER)) === 1 &&
      counters(find(r.after.you.spells, MESSENGER)) === 0,
  },
  {
    name: "counters_on_this [counter=Bushido n=2]",
    slot: "m_main",
    effect: {
      acts: [{ k: "counters_on_this", n: 2, counter: BUSHIDO_COUNTER }],
    },
    says: "Place 2 Bushido Counters on this card",
    you: { monsters: [TEST_CARD] },
    expect: (r) => counters(find(r.after.you.monsters, TEST_CARD)) === 2,
  },
  {
    name: "remove_counters [on=field]",
    slot: "m_main",
    says: "Remove up to 1 Spell Counter from your side of the field",
    effects: [
      {
        acts: [
          {
            k: "counters_on_target",
            side: "you",
            zone: "mzone",
            race: "Warrior",
          },
        ],
        limits: [{ k: "opt" }],
      },
      {
        acts: [{ k: "remove_counters", on: "field" }, DRAW],
        limits: [{ k: "opt" }],
      },
    ],
    moves: ["activate", "activate"],
    you: { monsters: [TEST_CARD, CELTIC] },
    expect: (r) => drew(r) && counters(mine(r)) === 0,
  },
  {
    name: "do_later [when=opp_turn]",
    ...act({ k: "do_later", when: "opp_turn", acts: [GAIN] }),
    says: "At the start of your opponent's next turn, gain 1000 LP",
    you: { hand: HAND },
    // stops at your opponent's Main Phase, before an attack can take LP away
    until: (e) => e.turn >= 4 && e.pending?.type === M.SELECT_IDLECMD,
    expect: ({ after }) => after.you.lp === START_LP + 1000,
  },
  {
    name: "do_after_paying [cost not paid]",
    ...act({
      k: "do_after_paying",
      costs: [{ k: "banish_cards", ...ONLY_CELTIC }],
      acts: [GAIN],
    }),
    says: 'You can banish 1 "Celtic Guardian" from your GY, and if you do, gain 1000 LP',
    you: { hand: HAND },
    expect: ({ after }) => after.you.lp === START_LP,
  },
  {
    name: "opponent_can_stop [how=lp], opponent with too few LP",
    effect: { acts: [{ k: "opponent_can_stop", how: "lp", n: 8000 }, DRAW] },
    says: "Your opponent can pay 8000 LP to negate this effect",
    you: { hand: HAND },
    opponent: { lp: 5000 },
    expect: (r) => drew(r) && r.after.opp.lp === 5000,
  },
  ...["hand", "grave", "bottom"].map((after) => ({
    name: `reveal_top_card [after=${after}]`,
    ...act({
      k: "reveal_top_card",
      after,
      monster_acts: [GAIN],
      spell_acts: [DRAW],
    }),
    says: "Reveal the top card of your Deck, then",
    you: { hand: HAND, deck: [CELTIC] },
    lua: toDeckTop(CELTIC),
    expect: (r) =>
      r.after.you.lp === START_LP + 1000 &&
      {
        hand: has(r.after.you.hand, CELTIC),
        grave: has(r.after.you.gy, CELTIC),
        bottom: !has(r.after.you.hand, CELTIC) && !has(r.after.you.gy, CELTIC),
      }[after],
  })),
  // One Blue-Eyes White Dragon of ours, the other two on the opponent's field (Farn Magi, Discord, Dec 31).
  ...[
    ["either_field", { monsters: [BLUE_EYES] }],
    ["hand_either_field", { hand: [BLUE_EYES] }],
  ].map(([materials, ours]) => ({
    name: `fusion_summon_from [materials=${materials}]`,
    ...act({ k: "fusion_summon_from", materials }),
    says: "either field as Fusion Material",
    you: {
      ...ours,
      hand: [TEST_CARD, ...(ours.hand || []), 23995346],
    },
    opponent: { monsters: [BLUE_EYES, BLUE_EYES] },
    expect: ({ after }) =>
      has(after.you.monsters, 23995346) && !has(after.opp.monsters, BLUE_EYES),
  })),
  {
    name: "fusion_summon_from [materials=hand_field]",
    ...act({ k: "fusion_summon_from" }),
    says: "using monsters from your hand or field as Fusion Material",
    you: {
      hand: [TEST_CARD, BLUE_EYES, 23995346],
      monsters: [BLUE_EYES, BLUE_EYES],
    },
    expect: ({ after }) => has(after.you.monsters, 23995346),
  },
];

const always = (piece) => ({ kind: "continuous", acts: [piece] });
const ALWAYS_ON = [
  {
    name: "activations_per_turn [who=you card=spell]",
    slot: "s_cont",
    effect: always({ k: "activations_per_turn", who: "you", n: 1 }),
    says: "You can only activate 1 Spell Card per turn",
    you: { spells_up: [TEST_CARD], hand: [POT, POT] },
    moves: [POT, POT],
    expect: ({ before, after }) =>
      count(after.you.gy, POT) - count(before.you.gy, POT) === 1,
  },
  {
    name: "activations_per_turn [who=opp], you are free",
    slot: "s_cont",
    effect: always({ k: "activations_per_turn", who: "opp", n: 1 }),
    says: "Your opponent can only activate 1 Spell Card per turn",
    you: { spells_up: [TEST_CARD], hand: [POT, POT] },
    moves: [POT, POT],
    expect: ({ before, after }) =>
      count(after.you.gy, POT) - count(before.you.gy, POT) === 2,
  },
  {
    name: "activations_per_turn [card=trap]",
    slot: "s_cont",
    effect: always({ k: "activations_per_turn", card: "trap", n: 1 }),
    says: "Each player can only activate 1 Trap Card per turn",
    you: { spells_up: [TEST_CARD], spells: [JAR_OF_GREED, JAR_OF_GREED] },
    moves: [JAR_OF_GREED, JAR_OF_GREED],
    answer: holdUntilTurn3,
    expect: ({ after }) => count(after.you.gy, JAR_OF_GREED) === 1,
  },
  {
    name: "special_summons_per_turn [who=you n=2]",
    slot: "s_cont",
    effect: always({ k: "special_summons_per_turn", who: "you", n: 2 }),
    says: "You can only Special Summon twice per turn",
    you: { spells_up: [TEST_CARD], gy: [CELTIC, CELTIC, CELTIC] },
    lua: `for i=1,3 do local c=${first(0, "LOCATION_GRAVE")} if c then Duel.SpecialSummon(c,0,0,0,false,false,POS_FACEUP) end end`,
    moves: [],
    passive: true,
    expect: ({ after }) => after.you.monsters.length === 2,
  },
  {
    name: "pay_lp_to [what=summon who=you]",
    slot: "s_cont",
    effect: always({ k: "pay_lp_to", who: "you", what: "summon", n: 600 }),
    says: "You must pay 600 LP to Special Summon a monster",
    you: { spells_up: [TEST_CARD], hand: [83764718], gy: [CELTIC] },
    moves: [83764718],
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) && after.you.lp === START_LP - 600,
  },
  {
    name: "pay_lp_to [who=opp], you do not pay",
    slot: "s_cont",
    effect: always({ k: "pay_lp_to", who: "opp", what: "activate", n: 600 }),
    says: "Your opponent must pay 600 LP to activate a card or effect",
    you: { spells_up: [TEST_CARD], hand: [POT] },
    moves: [POT],
    expect: ({ after }) => after.you.lp === START_LP && has(after.you.gy, POT),
  },
  {
    name: "replace_destruction [how=discard by=effect]",
    slot: "s_cont",
    effect: always({ k: "replace_destruction", how: "discard", by: "effect" }),
    says: "you can discard 1 card instead",
    you: { spells_up: [TEST_CARD], monsters: [CELTIC], hand: [KURIBOH] },
    lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    answer: (e, p) =>
      p.type === M.SELECT_EFFECTYN && p.player === 0
        ? { type: R.SELECT_EFFECTYN, yes: true }
        : null,
    passive: true,
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) && has(after.you.gy, KURIBOH),
  },
  {
    name: "replace_destruction [by=battle], destroyed by an effect",
    slot: "s_cont",
    effect: always({
      k: "replace_destruction",
      how: "destroy_this",
      by: "battle",
    }),
    says: "would be destroyed by battle, you can destroy this card instead",
    you: { spells_up: [TEST_CARD], monsters: [CELTIC] },
    lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    answer: (e, p) =>
      p.type === M.SELECT_EFFECTYN && p.player === 0
        ? { type: R.SELECT_EFFECTYN, yes: true }
        : null,
    passive: true,
    expect: ({ after }) => !has(after.you.monsters, CELTIC),
  },
  {
    name: "stats_per_counter [side=both stat=DEF per=field]",
    slot: "s_cont",
    effects: [
      always({
        k: "stats_per_counter",
        amount: 200,
        stat: "DEF",
        side: "both",
        per: "field",
      }),
      { acts: [{ k: "counters_on_this", n: 2 }] },
    ],
    says: "Monsters on the field gain 200 DEF for each Spell Counter on the field",
    you: { spells_up: [TEST_CARD], monsters: [CELTIC] },
    opponent: { monsters: [KURIBOH] },
    expect: (r) =>
      mine(r).defense === 1600 &&
      find(r.after.opp.monsters, KURIBOH).defense === 600 &&
      mine(r).attack === 1400,
  },
];

const ignition = (limit, more) => ({
  slot: "m_main",
  effect: { acts: [DRAW], limits: [limit] },
  you: { monsters: [TEST_CARD] },
  ...more,
});
const LIMITS = [
  {
    name: "opt_n [n=3]",
    ...ignition(
      { k: "opt_n", n: 3 },
      { moves: ["activate", "activate", "activate", "activate"] },
    ),
    says: "You can only use this effect up to 3 times per turn",
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length === 3,
  },
];

// The "or" block with more than two effects, and with a cost on one effect only.
const branch = (acts, more = {}) => ({ acts, ...more });
const CHOICES = [
  {
    name: "choose_effect [5 branches]",
    ...act({
      k: "choose_effect",
      branches: [
        branch([DRAW]),
        branch([GAIN]),
        branch([{ k: "recover", n: 200 }]),
        branch([{ k: "recover", n: 300 }]),
        branch([{ k: "recover", n: 400 }]),
      ],
    }),
    says: "Activate 1 of these effects;\n● Draw 1 card.\n● Gain 1000 LP.\n● Gain 200 LP.\n● Gain 300 LP.\n● Gain 400 LP",
    you: { hand: HAND },
    answer: (e, p) =>
      p.type === M.SELECT_OPTION && p.player === 0
        ? { type: R.SELECT_OPTION, index: p.options.length - 1 }
        : null,
    expect: ({ before, after }) =>
      after.you.lp === START_LP + 400 &&
      after.you.deck.length === before.you.deck.length,
  },
  {
    name: "choose_effect [each_once], second use picks the other effect",
    slot: "m_main",
    effect: {
      acts: [
        {
          k: "choose_effect",
          pick: "each_once",
          branches: [branch([GAIN]), branch([DRAW])],
        },
      ],
    },
    says: "but you can only use each of these effects once per turn",
    you: { monsters: [TEST_CARD] },
    moves: ["activate", "activate", "activate"],
    answer: (e, p) =>
      p.type === M.SELECT_OPTION && p.player === 0
        ? { type: R.SELECT_OPTION, index: 0 }
        : null,
    expect: (r) => r.after.you.lp === START_LP + 1000 && drew(r),
  },
];

export const SETTING_CASES = [
  ...CONDITIONS,
  ...MOMENTS,
  ...COSTS,
  ...ACTIONS,
  ...ALWAYS_ON,
  ...LIMITS,
  ...CHOICES,
];

// Activates a card from the Main Phase as Chain Link 1 (chainTestCardAt counts from it).
function startChain(code) {
  return (e, p) => {
    const index = p.activates.findIndex((c) => c.code === code);
    if (index < 0) return null;
    e.chained = 1;
    return { type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index };
  };
}

// Goes to the Battle Phase from your Main Phase.
function toBattle() {
  return { type: R.SELECT_IDLECMD, action: I.TO_BP, index: null };
}
// In your Battle Phase of turn 3, your first monster attacks your opponent's first monster once; then Main Phase 2.
function attackOnce(e, p) {
  if (p.player !== 0 || e.turn !== 3) return null;
  // the attack target, which the CPU would not pick for a losing attack
  if (p.type === M.SELECT_CARD && e.attacked && !e.targeted) {
    e.targeted = true;
    return { type: R.SELECT_CARD, indicies: [0] };
  }
  if (p.type !== M.SELECT_BATTLECMD) return null;
  if (!e.attacked && p.attacks.length) {
    e.attacked = true;
    return { type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 };
  }
  return { type: R.SELECT_BATTLECMD, action: B.TO_M2, index: null };
}

// Your first two turns pass without using anything, so a Set Trap is still there on turn 3.
function holdUntilTurn3(e, p) {
  if (p.player !== 0 || e.turn >= 3) return null;
  if (p.type === M.SELECT_CHAIN && !p.forced)
    return { type: R.SELECT_CHAIN, index: null };
  if (p.type === M.SELECT_IDLECMD)
    return { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
  return null;
}

// A move that Normal Summons a card from the hand.
function summonCard(code) {
  return (e, p) => {
    const index = p.summons.findIndex((c) => c.code === code);
    return index < 0
      ? null
      : { type: R.SELECT_IDLECMD, action: I.SELECT_SUMMON, index };
  };
}

// Chains the other Quick-Play Spells until the chain is `link` - 1 links long, then the test card.
function chainTestCardAt(link) {
  return (e, p) => {
    if (!e.chained || p.type !== M.SELECT_CHAIN || p.player !== 0) return null;
    const test = p.selects.findIndex((c) => c.code === TEST_CARD);
    const other = p.selects.findIndex((c) => c.code === TYPHOON);
    if (e.chained + 1 < link && other >= 0) {
      e.chained += 1;
      return { type: R.SELECT_CHAIN, index: other };
    }
    return test >= 0 ? { type: R.SELECT_CHAIN, index: test } : null;
  };
}

// Lua that sends your first monster to the GY as material of a Summon of this kind, as the engine tells it.
function materialEvent(reason) {
  return `local c=${first(0, "LOCATION_MZONE")} Duel.SendtoGrave(c,REASON_MATERIAL|${reason}|REASON_EFFECT) Duel.RaiseEvent(Group.FromCards(c),EVENT_BE_MATERIAL,nil,${reason},0,0,0)`;
}
