// One duel (or more) for every Mod Maker block of data/mod-blocks.json: the board, the test card's blocks and what must
// be true afterwards. mod_blocks.test.mjs plays them; block_duel.mjs explains the fields.
import { TEST_CARD, L, M, R, I } from "./block_duel.mjs";
import { newCases } from "./mod_block_dec31_cases.mjs";
import { discordCases } from "./mod_block_jan1_cases.mjs";
import { laterCardCases } from "./mod_block_jan1b_cases.mjs";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const DARK_MAGICIAN = 46986414; // Level 7 DARK Spellcaster, 2500/2100
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend, 300/200
const POT = 55144522; // Normal Spell: draw 2
const TYPHOON = 5318639; // Quick-Play Spell
const MIRROR_FORCE = 44095762; // Normal Trap
const PENDANT = 65169794; // Equip Spell, +500 ATK
const MESSENGER = 44656491; // Continuous Spell
const NECROVALLEY = 47355498; // Field Spell
const SOLDIER = 5405694; // Ritual Monster, Level 8
const SPELL_COUNTER = 0x1;
const WEDGE_COUNTER = 0x1002;

const DRAW = { k: "draw", n: 1 };
const GAIN = { k: "recover", n: 1000 };
const ONLY_CELTIC = { names: ["Celtic Guardian"], codes: [CELTIC] };
const HAND = [TEST_CARD];
const codes = (cards) => cards.map((card) => card.code);
const has = (cards, code) => codes(cards).includes(code);
const find = (cards, code) => cards.find((card) => card.code === code);
const drew = ({ before, after }) =>
  after.you.deck.length < before.you.deck.length;
const act = (piece, more = {}) => ({ effect: { acts: [piece], ...more } });

// A condition block: the same card on a board where it holds and on one where it does not.
const condition = (piece, yes, no) => [
  {
    name: `${piece.k} holds`,
    effect: { conds: [piece], acts: [DRAW] },
    ...yes,
    you: { hand: HAND, ...yes.you },
    expect: (r) => r.offered && drew(r),
  },
  {
    name: `${piece.k} does not hold`,
    effect: { conds: [piece], acts: [DRAW] },
    ...no,
    you: { hand: HAND, ...no.you },
    expect: (r) => !r.offered,
  },
];
// A moment block on a monster: a Spell's Lua causes the event, and the monster's effect gains 700 LP.
const moment = (piece, event, { board = {}, never } = {}) => {
  const one = {
    slot: "m_main",
    effect: { conds: [piece], acts: [{ k: "recover", n: 700 }] },
    trigger: true,
    ...board,
    you: {
      ...board.you,
      monsters: [TEST_CARD, ...(board.you?.monsters || [])],
    },
  };
  const gained = (r) =>
    (r.after.you.lp - r.before.you.lp + 100000) % 1000 ===
    (event.includes("Pay") ? 400 : 700);
  const cases = [{ ...one, name: `${piece.k} is seen`, event, expect: gained }];
  if (never)
    cases.push({
      ...one,
      name: `${piece.k} ignores another event`,
      event: never,
      expect: ({ after }) => after.you.lp <= 8000,
    });
  return cases;
};
const cost = (piece, you, expect) => ({
  name: piece.k,
  effect: { costs: [piece], acts: [GAIN] },
  you: { hand: HAND, ...you },
  expect: (r) => r.offered && r.after.you.lp === 9000 && expect(r),
});
const first = (player, location) =>
  `Duel.GetMatchingGroup(function(c) return not c:IsCode(${TEST_CARD}) end,${player},${location},0,nil):GetFirst()`;

const CONDITIONS = [
  ...condition(
    { k: "chain_link_min", n: 2 },
    {
      moves: [TYPHOON],
      you: { hand: [TYPHOON], spells: [TEST_CARD, MIRROR_FORCE] },
      slot: "s_quick",
      answer: (e, p) =>
        p.type === M.SELECT_CHAIN &&
        p.player === 0 &&
        e.turn === 3 &&
        p.selects.some((c) => c.code === TEST_CARD)
          ? {
              type: R.SELECT_CHAIN,
              index: p.selects.findIndex((c) => c.code === TEST_CARD),
            }
          : null,
    },
    {},
  ).map((one, i) => (i ? one : { ...one, expect: drew })),
  ...condition(
    {
      k: "count_cards",
      how: "least",
      n: 2,
      zone: "mzone",
      kind: "monster",
      race: "Warrior",
    },
    { you: { monsters: [CELTIC, CELTIC] } },
    { you: { monsters: [CELTIC, BLUE_EYES] } },
  ),
  ...condition(
    { k: "count_cards", how: "exact", n: 0, zone: "gy" },
    {},
    { you: { gy: [CELTIC] } },
  ),
  ...condition(
    { k: "compare_cards", how: "fewer", zone: "mzone" },
    { opponent: { monsters: [CELTIC] } },
    { you: { monsters: [CELTIC] }, opponent: { monsters: [CELTIC] } },
  ),
  ...condition(
    { k: "different_cards", n: 2, what: "attr", zone: "gy" },
    { you: { gy: [CELTIC, BLUE_EYES] } },
    { you: { gy: [CELTIC, CELTIC] } },
  ),
  ...condition(
    { k: "all_yours_are", race: "Dragon" },
    { you: { monsters: [BLUE_EYES] } },
    { you: { monsters: [BLUE_EYES, CELTIC] } },
  ),
  ...condition(
    { k: "total_stat", stat: "ATK", how: "least", n: 4000 },
    { you: { monsters: [BLUE_EYES, CELTIC] } },
    { you: { monsters: [BLUE_EYES] } },
  ),
  ...condition(
    { k: "total_stat", stat: "DEF", how: "lower" },
    { you: { monsters: [CELTIC] }, opponent: { monsters: [BLUE_EYES] } },
    { you: { monsters: [BLUE_EYES] }, opponent: { monsters: [CELTIC] } },
  ),
  ...condition(
    { k: "highest_atk_yours" },
    { you: { monsters: [BLUE_EYES] }, opponent: { monsters: [CELTIC] } },
    { you: { monsters: [CELTIC] }, opponent: { monsters: [BLUE_EYES] } },
  ),
  ...condition(
    { k: "player_summoned_count", summon: "special", n: 1 },
    {
      you: { gy: [CELTIC] },
      lua: `Duel.SpecialSummon(${first(0, "LOCATION_GRAVE")},0,0,0,false,false,POS_FACEUP)`,
    },
    {},
  ),
  ...condition(
    { k: "activated_this_turn", card: "spell", n: 1 },
    { you: { hand: [TEST_CARD, POT] }, moves: [POT, "activate"] },
    {},
  ),
  ...condition(
    { k: "destroyed_this_turn", by: "effect", race: "Warrior" },
    {
      you: { monsters: [CELTIC] },
      lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    },
    {
      you: { monsters: [BLUE_EYES] },
      lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    },
  ),
  ...condition(
    { k: "damage_this_turn", n: 500 },
    { lua: "Duel.Damage(0,500,REASON_EFFECT)" },
    { lua: "Duel.Damage(0,400,REASON_EFFECT)" },
  ),
];

const TOSS = "Duel.TossCoin(0,1)";
const MOMENTS = [
  ...moment(
    { k: "returned_to_deck", from: "gy" },
    `Duel.SendtoDeck(${first(0, "LOCATION_GRAVE")},nil,2,REASON_EFFECT)`,
    {
      board: { you: { gy: [CELTIC], hand: [KURIBOH] } },
      never: `Duel.SendtoDeck(${first(0, "LOCATION_HAND")},nil,2,REASON_EFFECT)`,
    },
  ),
  ...moment(
    { k: "control_changes", who: "you" },
    `Duel.GetControl(${first(1, "LOCATION_MZONE")},0)`,
    {
      board: {
        opponent: { monsters: [CELTIC] },
        you: { monsters: [BLUE_EYES] },
      },
      never: `Duel.GetControl(${first(0, "LOCATION_MZONE")},1)`,
    },
  ),
  ...moment(
    { k: "position_changed", to_pos: "defense" },
    `Duel.ChangePosition(${first(0, "LOCATION_MZONE")},POS_FACEUP_DEFENSE)`,
    {
      board: {
        you: { monsters: [CELTIC] },
        opponent: { monsters: [BLUE_EYES] },
      },
      never: `Duel.ChangePosition(${first(1, "LOCATION_MZONE")},POS_FACEUP_DEFENSE)`,
    },
  ),
  ...moment(
    { k: "searched_from_deck", kind: "monster" },
    `Duel.SendtoHand(${first(0, "LOCATION_DECK")},nil,REASON_EFFECT)`,
    {
      never: "Duel.Draw(0,1,REASON_EFFECT)",
    },
  ),
  ...moment({ k: "lp_paid", n: 300 }, "Duel.PayLPCost(0,300)", {
    never: "Duel.PayLPCost(0,200)",
  }),
  ...moment({ k: "rolled", what: "coin" }, TOSS, {
    never: "Duel.TossDice(0,1)",
  }),
  ...moment({ k: "rolled", what: "die" }, "Duel.TossDice(0,1)", {
    never: TOSS,
  }),
  ...["heads", "tails"].map((result) => ({
    name: `rolled reads ${result}`,
    slot: "m_main",
    effect: {
      conds: [{ k: "rolled", what: "coin", result }],
      acts: [{ k: "recover", n: 700 }],
    },
    event: `local v=${TOSS} Duel.SetLP(1,v==COIN_HEADS and 5000 or 4000)`,
    trigger: true,
    you: { monsters: [TEST_CARD] },
    expect: ({ after }) =>
      (after.you.lp === 8700) ===
      (after.opp.lp === (result === "heads" ? 5000 : 4000)),
  })),
  {
    name: "becomes_target by an attack",
    slot: "m_main",
    effect: {
      conds: [{ k: "becomes_target", by: "attack" }],
      acts: [{ k: "recover", n: 700 }],
    },
    you: { monsters: [TEST_CARD] },
    opponent: { monsters: [CELTIC] },
    passive: true,
    trigger: true,
    until: (e) => e.turn > 4,
    expect: ({ after }) => after.you.lp > 8000,
  },
  {
    name: "becomes_target by an effect",
    slot: "m_main",
    effect: {
      conds: [{ k: "becomes_target", by: "effect" }],
      acts: [{ k: "recover", n: 700 }],
    },
    you: { monsters: [TEST_CARD], hand: [PENDANT] },
    trigger: true,
    moves: [PENDANT],
    expect: ({ after }) => after.you.lp === 8700,
  },
  ...moment(
    { k: "used_as_material", summon: "fusion" },
    `Duel.SendtoGrave(${first(0, "LOCATION_MZONE")},REASON_MATERIAL|REASON_FUSION|REASON_EFFECT) local g=Duel.GetMatchingGroup(Card.IsCode,0,LOCATION_GRAVE,0,nil,${CELTIC}) Duel.RaiseEvent(g,EVENT_BE_MATERIAL,nil,REASON_FUSION,0,0,0)`,
    { board: { you: { monsters: [CELTIC] } } },
  ),
  ...moment(
    { k: "counter_placed", counter: SPELL_COUNTER, who: "you" },
    `local c=${first(0, "LOCATION_MZONE")} c:EnableCounterPermit(0x1) c:AddCounter(0x1,1)`,
    {
      board: { you: { monsters: [CELTIC] } },
    },
  ),
];

const COSTS = [
  cost(
    { k: "reveal_cards", kind: "monster" },
    { hand: [TEST_CARD, CELTIC] },
    ({ after }) => has(after.you.hand, CELTIC),
  ),
  cost(
    { k: "return_yours", kind: "monster" },
    { monsters: [CELTIC] },
    ({ after }) => has(after.you.hand, CELTIC),
  ),
  cost(
    { k: "shuffle_gy", n: 2 },
    { gy: [CELTIC, CELTIC, CELTIC] },
    ({ after }) => after.you.gy.length === 2,
  ),
  cost(
    { k: "send_from_deck", ...ONLY_CELTIC },
    { deck: [CELTIC] },
    ({ after }) => has(after.you.gy, CELTIC),
  ),
  cost({ k: "banished_to_gy" }, { banished: [CELTIC] }, ({ after }) =>
    has(after.you.gy, CELTIC),
  ),
  cost(
    {
      k: "hand_to_deck",
      to: "deckbottom",
      names: ["Kuriboh"],
      codes: [KURIBOH],
    },
    { hand: [TEST_CARD, KURIBOH] },
    ({ after }) =>
      !has(after.you.hand, KURIBOH) && has(after.you.deck, KURIBOH),
  ),
  cost(
    { k: "yours_to_defense" },
    { monsters: [CELTIC] },
    ({ after }) => after.you.monsters[0].position === 4,
  ),
  {
    name: "remove_counters_cost",
    slot: "m_main",
    effects: [
      {
        acts: [{ k: "counters_on_this", n: 2, counter: WEDGE_COUNTER }],
        limits: [{ k: "opt" }],
      },
      {
        costs: [{ k: "remove_counters_cost", n: 2, counter: WEDGE_COUNTER }],
        acts: [DRAW],
      },
    ],
    moves: ["activate", "activate"],
    you: { monsters: [TEST_CARD] },
    expect: (r) => r.offered && drew(r),
  },
];

const FIELD = {
  you: { hand: HAND, monsters: [CELTIC] },
  opponent: { monsters: [BLUE_EYES], spells: [MIRROR_FORCE] },
};
const mine = (r) => find(r.after.you.monsters, CELTIC);
const onMine = { side: "you", race: "Warrior" };
const ACTIONS = [
  {
    name: "discard_from_opp_hand",
    ...act({ k: "discard_from_opp_hand", kind: "monster" }),
    you: { hand: HAND },
    opponent: { hand: [POT, CELTIC] },
    expect: ({ after }) =>
      codes(after.opp.gy).includes(CELTIC) &&
      codes(after.opp.hand).includes(POT),
  },
  {
    name: "excavate_cards",
    ...act({ k: "excavate_cards", dig: 3, kind: "monster" }),
    you: { hand: HAND },
    expect: ({ after }) => after.you.hand.length === 2,
  },
  {
    name: "excavate_until",
    ...act({
      k: "excavate_until",
      get: "summon",
      ...ONLY_CELTIC,
      rest: "grave",
    }),
    you: { hand: HAND, deck: [CELTIC] },
    expect: ({ after }) => has(after.you.monsters, CELTIC),
  },
  {
    name: "mill_until",
    ...act({ k: "mill_until", ...ONLY_CELTIC }),
    you: { hand: HAND, deck: [CELTIC] },
    expect: ({ after }) => has(after.you.gy, CELTIC),
  },
  {
    name: "draw_per_card",
    ...act({ k: "draw_per_card", n: 2, zone: "mzone" }),
    you: { hand: HAND, monsters: [CELTIC, CELTIC, CELTIC] },
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length === 2,
  },
  {
    name: "set_spell_traps",
    ...act({ k: "set_spell_traps", kind: "trap", zone: "deck" }),
    you: { hand: HAND, deck: [MIRROR_FORCE] },
    expect: ({ after }) => has(after.you.spells, MIRROR_FORCE),
  },
  {
    name: "set_spell_traps, activated the same turn",
    ...act({
      k: "set_spell_traps",
      kind: "spell",
      stype: "quick",
      zone: "gy",
      this_turn: true,
    }),
    you: { hand: HAND, gy: [TYPHOON] },
    opponent: { spells: [MIRROR_FORCE] },
    moves: ["activate", TYPHOON],
    expect: ({ after }) => has(after.opp.gy, MIRROR_FORCE),
  },
  {
    name: "place_faceup, Continuous Spell",
    ...act({
      k: "place_faceup",
      zone: "deck",
      names: ["Messenger of Peace"],
      codes: [MESSENGER],
    }),
    you: { hand: HAND, deck: [MESSENGER] },
    expect: ({ after }) => find(after.you.spells, MESSENGER)?.position & 5,
  },
  {
    name: "place_faceup, Field Spell",
    ...act({ k: "place_faceup", zone: "gy" }),
    you: { hand: HAND, gy: [NECROVALLEY] },
    expect: ({ after }) => has(after.you.spells, NECROVALLEY),
  },
  {
    name: "equip_spell_from",
    ...act({ k: "equip_spell_from", zone: "gy" }),
    you: { hand: HAND, monsters: [CELTIC], gy: [PENDANT] },
    expect: (r) => mine(r).attack === 1900,
  },
  {
    name: "equip_monster_from",
    ...act({ k: "equip_monster_from", gain: "its_atk" }),
    ...FIELD,
    expect: (r) =>
      mine(r).attack === 4400 && has(r.after.you.spells, BLUE_EYES),
  },
  {
    name: "target_level",
    ...act({ k: "target_level", mode: "plus", amount: 2, ...onMine }),
    ...FIELD,
    expect: (r) => mine(r).level === 6,
  },
  {
    name: "all_levels",
    ...act({ k: "all_levels", mode: "set", amount: 7 }),
    you: { hand: HAND, monsters: [CELTIC, BLUE_EYES] },
    expect: ({ after }) => after.you.monsters.every((c) => c.level === 7),
  },
  {
    name: "target_attribute",
    ...act({ k: "target_attribute", new_attr: "FIRE", ...onMine }),
    ...FIELD,
    expect: (r) => mine(r).attribute === 4,
  },
  {
    name: "target_attribute, your choice",
    ...act({ k: "target_attribute", ...onMine }),
    ...FIELD,
    expect: (r) => mine(r).attribute !== 1,
  },
  {
    name: "target_type",
    ...act({ k: "target_type", new_race: "Dragon", ...onMine }),
    ...FIELD,
    expect: (r) => String(mine(r).race) === "8192",
  },
  {
    name: "target_name",
    effect: {
      acts: [
        {
          k: "target_name",
          new_code: DARK_MAGICIAN,
          new_name: "Dark Magician",
          ...onMine,
        },
        {
          k: "do_if",
          conds: [
            {
              k: "count_cards",
              n: 1,
              zone: "mzone",
              names: ["Dark Magician"],
              codes: [DARK_MAGICIAN],
            },
          ],
          acts: [GAIN],
        },
      ],
    },
    ...FIELD,
    expect: ({ after }) => after.you.lp === 9000,
  },
  {
    name: "target_negate",
    ...act({ k: "target_negate", zone: "st" }),
    you: { hand: HAND },
    opponent: { spells_up: [MESSENGER] },
    expect: ({ after }) => (find(after.opp.spells, MESSENGER).status & 1) === 1,
  },
  {
    name: "target_protect",
    effect: {
      acts: [
        { k: "target_protect", from: "effects", kind: "monster" },
        { k: "move_all", side: "you", zone: "mzone", to: "destroy" },
      ],
    },
    you: FIELD.you,
    expect: ({ after }) => has(after.you.monsters, CELTIC),
  },
  {
    name: "target_unaffected",
    effect: { acts: [{ k: "target_unaffected", from: "other" }] },
    moves: ["activate", 53129443],
    you: { hand: [TEST_CARD, 53129443], monsters: [CELTIC] },
    opponent: { monsters: [BLUE_EYES] },
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) && !after.opp.monsters.length,
  },
  {
    name: "target_move_zone",
    ...act({ k: "target_move_zone" }),
    you: FIELD.you,
    expect: ({ before, after }) =>
      before.you.monsters[0].sequence !== after.you.monsters[0].sequence,
  },
  {
    name: "column_of_this",
    slot: "m_main",
    effect: { acts: [{ k: "column_of_this", to: "hand" }] },
    you: { monsters: [TEST_CARD] },
    opponent: { monsters: [KURIBOH, KURIBOH, KURIBOH, KURIBOH, KURIBOH] },
    expect: ({ after }) =>
      after.opp.monsters.length === 4 && has(after.opp.hand, KURIBOH),
  },
  {
    name: "column_of_target",
    ...act({ k: "column_of_target", zone: "mzone" }),
    you: { hand: HAND, monsters: [CELTIC, CELTIC, CELTIC, CELTIC, CELTIC] },
    opponent: { monsters: [BLUE_EYES] },
    expect: ({ after }) =>
      after.you.monsters.length === 4 && after.opp.monsters.length === 1,
  },
  {
    name: "extra_normal_summon_of",
    ...act({ k: "extra_normal_summon_of", race: "Warrior" }),
    you: { hand: [TEST_CARD, CELTIC, KURIBOH, KURIBOH] },
    moves: [
      "activate",
      (e, p) => ({
        type: R.SELECT_IDLECMD,
        action: I.SELECT_SUMMON,
        index: p.summons.findIndex((c) => c.code === KURIBOH),
      }),
    ],
    until: (e) => e.pending.summons?.length === 0,
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) &&
      after.you.monsters.filter((c) => c.code === KURIBOH).length === 1,
  },
  {
    name: "ritual_summon_by_effect",
    ...act({ k: "ritual_summon_by_effect" }),
    you: { hand: [TEST_CARD, SOLDIER, BLUE_EYES] },
    expect: ({ after }) =>
      has(after.you.monsters, SOLDIER) && has(after.you.gy, BLUE_EYES),
  },
  {
    name: "ritual_summon_by_effect, GY monsters",
    ...act({ k: "ritual_summon_by_effect", how: "banish_gy" }),
    you: { hand: [TEST_CARD, SOLDIER], gy: [BLUE_EYES] },
    expect: ({ after }) =>
      has(after.you.monsters, SOLDIER) && has(after.you.banished, BLUE_EYES),
  },
  {
    name: "summon_total_level",
    ...act({ k: "summon_total_level", zone: "gy", total: 8 }),
    you: { hand: HAND, gy: [CELTIC, CELTIC, KURIBOH] },
    expect: ({ after }) =>
      after.you.monsters.length === 2 && !has(after.you.monsters, KURIBOH),
  },
  {
    name: "only_summon_these",
    effect: { acts: [{ k: "only_summon_these", race: "Dragon" }] },
    moves: ["activate", 83764718],
    you: { hand: [TEST_CARD, 83764718], gy: [CELTIC, BLUE_EYES] },
    expect: ({ after }) =>
      has(after.you.monsters, BLUE_EYES) || !has(after.you.monsters, CELTIC),
  },
  {
    name: "counters_on_target",
    ...act({
      k: "counters_on_target",
      n: 2,
      counter: WEDGE_COUNTER,
      ...onMine,
      zone: "mzone",
    }),
    ...FIELD,
    expect: (r) => counters(mine(r)) === 2,
  },
  {
    name: "counters_on_all",
    ...act({ k: "counters_on_all", counter: SPELL_COUNTER }),
    ...FIELD,
    expect: ({ after }) =>
      [...after.you.monsters, ...after.opp.monsters].every(
        (c) => counters(c) === 1,
      ),
  },
  {
    name: "remove_counters",
    slot: "m_main",
    effects: [
      { acts: [{ k: "counters_on_this", n: 3 }], limits: [{ k: "opt" }] },
      { acts: [{ k: "remove_counters", n: 2 }, DRAW], limits: [{ k: "opt" }] },
    ],
    moves: ["activate", "activate"],
    you: { monsters: [TEST_CARD] },
    expect: (r) =>
      drew(r) && counters(find(r.after.you.monsters, TEST_CARD)) < 3,
  },
];
function counters(card) {
  return Object.values(card.counters || {}).reduce(
    (sum, entry) => sum + (entry.count ?? entry),
    0,
  );
}

const branch = (acts, more = {}) => ({ acts, ...more });
// Answers a choice between effects with the option at this place in the list.
const choose = (place) => (e, p) =>
  p.type === M.SELECT_OPTION
    ? { type: R.SELECT_OPTION, index: Math.min(place, p.options.length - 1) }
    : null;
const options = (r) => r.prompts.filter((p) => p.type === M.SELECT_OPTION);
const HOLDERS = [
  {
    name: "do_if, true",
    ...act({
      k: "do_if",
      conds: [{ k: "count_cards", n: 1, zone: "gy" }],
      acts: [GAIN],
      else_acts: [DRAW],
    }),
    you: { hand: HAND, gy: [CELTIC] },
    expect: ({ after }) => after.you.lp === 9000,
  },
  {
    name: "do_if, false",
    ...act({
      k: "do_if",
      conds: [{ k: "count_cards", n: 1, zone: "gy" }],
      acts: [GAIN],
      else_acts: [DRAW],
    }),
    you: { hand: HAND },
    expect: (r) => r.after.you.lp === 8000 && drew(r),
  },
  {
    name: "do_later, End Phase",
    ...act({ k: "do_later", when: "end_phase", acts: [GAIN] }),
    you: { hand: HAND },
    until: (e) => e.turn >= 4,
    expect: ({ before, after }) =>
      before.you.lp === 8000 && after.you.lp > 8000,
  },
  {
    name: "do_later, your Standby Phase",
    ...act({ k: "do_later", when: "your_standby", acts: [GAIN] }),
    you: { hand: HAND, monsters: [BLUE_EYES] },
    until: (e) => e.turn >= 5,
    expect: ({ after }) => after.you.lp === 9000,
  },
  {
    name: "do_after_paying",
    ...act({
      k: "do_after_paying",
      costs: [{ k: "reveal_cards" }],
      acts: [{ k: "target_level", side: "you", amount: 9 }],
    }),
    you: { hand: [TEST_CARD, KURIBOH], monsters: [CELTIC] },
    expect: (r) => mine(r).level === 9,
  },
  {
    name: "opponent_can_stop",
    effect: { acts: [{ k: "opponent_can_stop", how: "lp", n: 800 }, DRAW] },
    you: { hand: HAND },
    expect: (r) => !drew(r) && r.after.opp.lp === 7200,
  },
  {
    name: "opponent_can_stop, not stopped",
    effect: { acts: [{ k: "opponent_can_stop", how: "discard", n: 1 }, DRAW] },
    you: { hand: HAND },
    expect: drew,
  },
  {
    name: "reveal_top_card",
    ...act({
      k: "reveal_top_card",
      after: "grave",
      monster_acts: [GAIN],
      spell_acts: [DRAW],
    }),
    you: { hand: HAND },
    expect: ({ after }) => after.you.lp === 9000 && after.you.gy.length === 2,
  },
  {
    name: "choose_effect, the chosen effect only",
    ...act({ k: "choose_effect", branches: [branch([DRAW]), branch([GAIN])] }),
    you: { hand: HAND },
    answer: choose(1),
    expect: (r) =>
      options(r).length === 1 && r.after.you.lp === 9000 && !drew(r),
  },
  {
    name: "choose_effect, an effect that cannot be activated is not offered",
    ...act({
      k: "choose_effect",
      branches: [
        branch([DRAW], { conds: [{ k: "count_cards", n: 1, zone: "gy" }] }),
        branch([GAIN]),
      ],
    }),
    you: { hand: HAND },
    answer: choose(0),
    expect: (r) =>
      options(r).every((p) => p.options.length === 1) &&
      r.after.you.lp === 9000,
  },
  {
    name: "choose_effect, its cost and target",
    ...act({
      k: "choose_effect",
      branches: [
        branch([{ k: "target_level", amount: 9 }], {
          costs: [{ k: "lp", n: 500 }],
        }),
        branch([DRAW]),
      ],
    }),
    ...FIELD,
    opponent: {},
    answer: choose(0),
    expect: (r) => mine(r).level === 9 && r.after.you.lp === 7500 && !drew(r),
  },
  {
    name: "choose_effect, both if a condition holds",
    ...act({
      k: "choose_effect",
      pick: "both_if",
      both_conds: [{ k: "count_cards", n: 1, zone: "gy" }],
      branches: [branch([DRAW]), branch([GAIN])],
    }),
    you: { hand: HAND, gy: [CELTIC] },
    answer: choose(2),
    expect: (r) =>
      options(r)[0].options.length === 3 && drew(r) && r.after.you.lp === 9000,
  },
  {
    name: "choose_effect, both not offered without the condition",
    ...act({
      k: "choose_effect",
      pick: "both_if",
      both_conds: [{ k: "count_cards", n: 1, zone: "gy" }],
      branches: [branch([DRAW]), branch([GAIN])],
    }),
    you: { hand: HAND },
    answer: choose(2),
    expect: (r) => options(r)[0].options.length === 2,
  },
  {
    name: "choose_effect, each effect once per turn",
    slot: "m_main",
    effect: {
      acts: [
        {
          k: "choose_effect",
          pick: "each_once",
          branches: [branch([DRAW]), branch([GAIN])],
        },
      ],
    },
    you: { monsters: [TEST_CARD] },
    moves: ["activate", "activate", "activate"],
    answer: choose(0),
    expect: (r) =>
      !r.offered &&
      r.after.you.lp === 9000 &&
      r.before.you.deck.length - r.after.you.deck.length === 1,
  },
  {
    name: "choose_effect, the opponent chooses",
    ...act({
      k: "choose_effect",
      who: "opp",
      branches: [branch([DRAW]), branch([GAIN])],
    }),
    you: { hand: HAND },
    answer: choose(1),
    expect: (r) => options(r)[0].player === 1 && r.after.you.lp === 9000,
  },
  {
    name: "choose_effect, at random",
    ...act({
      k: "choose_effect",
      who: "random",
      branches: [branch([DRAW]), branch([GAIN])],
    }),
    you: { hand: HAND },
    expect: (r) => !options(r).length && drew(r) !== (r.after.you.lp === 9000),
  },
];

const always = (piece) => ({ kind: "continuous", acts: [piece] });
const ALWAYS_ON = [
  {
    name: "activations_per_turn",
    slot: "m_main",
    effect: always({ k: "activations_per_turn", card: "spell", n: 1 }),
    you: { monsters: [TEST_CARD], hand: [POT, POT] },
    moves: [POT, POT],
    expect: ({ before, after }) =>
      before.you.deck.length - after.you.deck.length === 2,
  },
  {
    name: "special_summons_per_turn",
    slot: "m_main",
    effect: always({ k: "special_summons_per_turn", n: 1 }),
    you: {
      monsters: [TEST_CARD],
      hand: [83764718, 83764718],
      gy: [CELTIC, CELTIC],
    },
    moves: [83764718, 83764718],
    expect: ({ after }) => after.you.monsters.length === 2,
  },
  {
    name: "pay_lp_to activate",
    slot: "m_main",
    effect: always({ k: "pay_lp_to", what: "activate", n: 600 }),
    you: { monsters: [TEST_CARD], hand: [POT] },
    moves: [POT],
    expect: ({ after }) => after.you.lp === 7400,
  },
  {
    name: "pay_lp_to Set",
    slot: "m_main",
    effect: always({ k: "pay_lp_to", what: "set", n: 600 }),
    you: { monsters: [TEST_CARD], hand: [MIRROR_FORCE] },
    moves: [
      (e, p) => ({
        type: R.SELECT_IDLECMD,
        action: I.SELECT_SPELL_SET,
        index: p.spell_sets.findIndex((c) => c.code === MIRROR_FORCE),
      }),
    ],
    expect: ({ after }) => after.you.lp === 7400,
  },
  {
    name: "replace_destruction, destroy this",
    slot: "m_main",
    effect: always({
      k: "replace_destruction",
      how: "destroy_this",
      race: "Warrior",
      not_token: true,
      level_min: 1,
      ...ONLY_CELTIC,
    }),
    you: { monsters: [TEST_CARD, CELTIC] },
    lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    passive: true,
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) && has(after.you.gy, TEST_CARD),
  },
  {
    name: "replace_destruction, banish from the GY",
    slot: "m_main",
    effect: always({ k: "replace_destruction", how: "banish_gy" }),
    you: { gy: [TEST_CARD], monsters: [CELTIC] },
    lua: `Duel.Destroy(${first(0, "LOCATION_MZONE")},REASON_EFFECT)`,
    passive: true,
    expect: ({ after }) =>
      has(after.you.monsters, CELTIC) && has(after.you.banished, TEST_CARD),
  },
  {
    name: "stats_per_counter",
    slot: "m_main",
    effects: [
      always({ k: "stats_per_counter", amount: 300, stat: "both" }),
      { acts: [{ k: "counters_on_this", n: 2 }] },
    ],
    you: { monsters: [TEST_CARD, CELTIC] },
    expect: (r) => mine(r).attack === 2000 && mine(r).defense === 1800,
  },
];

const ignition = (limit, more) => ({
  slot: "m_main",
  effect: { acts: [GAIN], limits: [limit] },
  you: { monsters: [TEST_CARD] },
  ...more,
});
const LIMITS = [
  {
    name: "no_response",
    effect: { acts: [DRAW], limits: [{ k: "no_response" }] },
    you: { hand: HAND, spells: [] },
    opponent: { spells: [TYPHOON] },
    expect: (r) =>
      drew(r) &&
      !r.prompts.some(
        (p) => p.type === M.SELECT_CHAIN && p.player === 1 && p.selects.length,
      ),
  },
  {
    name: "opt_n",
    ...ignition(
      { k: "opt_n", n: 2 },
      { moves: ["activate", "activate", "activate"] },
    ),
    expect: (r) => !r.offered && r.after.you.lp === 10000,
  },
  {
    name: "opt_faceup",
    ...ignition({ k: "opt_faceup" }, { moves: ["activate", "activate"] }),
    expect: (r) => !r.offered && r.after.you.lp === 9000,
  },
  {
    name: "opt_chain",
    ...ignition({ k: "opt_chain" }, { moves: ["activate", "activate"] }),
    expect: (r) => r.offered && r.after.you.lp === 10000,
  },
];

export const CASES = [
  ...newCases({ moment, cost, act, always }),
  ...discordCases({ condition, act, always }),
  ...laterCardCases({ condition, act, always, moment }),
  ...CONDITIONS,
  ...MOMENTS,
  ...COSTS,
  ...ACTIONS,
  ...HOLDERS,
  ...ALWAYS_ON,
  ...LIMITS,
];
export { L };
