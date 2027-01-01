// Duels for the Mod Maker blocks and settings a relic uses (data/mod-blocks.json, relic_options.py): the relic's
// effects, the board and what must be true afterwards. mod_blocks_relics.test.mjs plays them.
import { M, R } from "./block_duel.mjs";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend
const MOTHER_GRIZZLY = 57839750; // Level 4 WATER Beast
const POT = 55144522; // Normal Spell: draw 2
const START = 8000;

const WARRIOR = { race: "Warrior" };
const DRAGON = { race: "Dragon" };
const GAIN = { k: "gain_lp", n: 1000 };
const MAIN = { k: "main_phase", whose: "you" };
const YOU_MAY = { k: "you_choose" };
const codes = (cards) => cards.map((card) => card.code);
const count = (cards, code) =>
  codes(cards).filter((one) => one === code).length;
const has = (cards, code) => count(cards, code) > 0;
const lp =
  (amount) =>
  ({ after }) =>
    after.you.lp === amount;

// A relic used once in the duel, at the start of your Main Phase 1.
const once = (name, actions, rest) => ({
  name,
  relic: [
    {
      when: MAIN,
      if: [{ k: "once_per_duel" }, ...(rest.if || [])],
      do: [].concat(actions),
    },
  ],
  ...rest,
});
// A moment caused by a Spell: seen, and not seen when something else happens.
const moment = (name, when, event, other, board = {}) => [
  {
    name: `${name} is seen`,
    relic: [{ when, do: [GAIN] }],
    event,
    ...board,
    expect: ({ before, after }) => after.you.lp > before.you.lp,
  },
  {
    name: `${name} ignores another event`,
    relic: [{ when, do: [GAIN] }],
    event: other,
    ...board,
    expect: ({ before, after }) => after.you.lp <= before.you.lp,
  },
];
const at = (player, location, code) =>
  `Duel.GetMatchingGroup(Card.IsCode,${player},${location},0,nil,${code}):GetFirst()`;
const destroy = (player, code) =>
  `Duel.Destroy(${at(player, "LOCATION_MZONE", code)},REASON_EFFECT)`;
const FIELD = {
  you: { monsters: [CELTIC, BLUE_EYES] },
  opponent: { monsters: [CELTIC, BLUE_EYES] },
};

const MOMENTS = [
  ...moment(
    "destroyed, a Warrior",
    { k: "destroyed", side: "you", cards: WARRIOR },
    destroy(0, CELTIC),
    destroy(0, BLUE_EYES),
    FIELD,
  ),
  ...moment(
    "destroyed, either player's",
    { k: "destroyed", side: "either", cards: WARRIOR },
    destroy(1, CELTIC),
    destroy(1, BLUE_EYES),
    FIELD,
  ),
  ...moment(
    "damage taken, at least 500",
    { k: "damage_taken", amount: 500, by: "effect" },
    "Duel.Damage(0,600,REASON_EFFECT)",
    "Duel.Damage(0,400,REASON_EFFECT)",
  ),
  ...moment(
    "damage taken, by battle only",
    { k: "damage_taken", by: "battle" },
    "Duel.Damage(0,100,REASON_BATTLE)",
    "Duel.Damage(0,100,REASON_EFFECT)",
  ),
  ...moment(
    "added to hand, a Spell",
    { k: "added_to_hand", side: "you", cards: { kind: "spell" } },
    `Duel.SendtoHand(${at(0, "LOCATION_GRAVE", POT)},nil,REASON_EFFECT)`,
    `Duel.SendtoHand(${at(0, "LOCATION_GRAVE", CELTIC)},nil,REASON_EFFECT)`,
    { you: { gy: [POT, CELTIC] } },
  ),
  ...moment(
    "a card sent from the Deck to the GY",
    { k: "card_moves", side: "you", moved_from: "deck", moved_to: "gy" },
    `Duel.SendtoGrave(${at(0, "LOCATION_DECK", CELTIC)},REASON_EFFECT)`,
    `Duel.SendtoGrave(${at(0, "LOCATION_HAND", KURIBOH)},REASON_EFFECT)`,
    { you: { deck: [CELTIC], hand: [KURIBOH] } },
  ),
  ...moment(
    "a card returned from the GY to the hand",
    { k: "card_moves", side: "you", moved_from: "gy", moved_to: "hand" },
    `Duel.SendtoHand(${at(0, "LOCATION_GRAVE", CELTIC)},nil,REASON_EFFECT)`,
    `Duel.SendtoHand(${at(0, "LOCATION_DECK", KURIBOH)},nil,REASON_EFFECT)`,
    { you: { gy: [CELTIC], deck: [KURIBOH] } },
  ),
  ...moment(
    "a card added to the hand, not drawn",
    { k: "card_moves", side: "you", moved_from: "any", moved_to: "hand" },
    `Duel.SendtoHand(${at(0, "LOCATION_DECK", CELTIC)},nil,REASON_EFFECT)`,
    "Duel.Draw(0,1,REASON_EFFECT)",
    { you: { deck: [CELTIC] } },
  ),
  ...moment(
    "either player's monster banished from the field",
    {
      k: "card_moves",
      side: "either",
      moved_from: "field",
      moved_to: "banished",
      cards: { kind: "monster" },
    },
    `Duel.Remove(${at(1, "LOCATION_MZONE", CELTIC)},POS_FACEUP,REASON_EFFECT)`,
    `Duel.Remove(${at(0, "LOCATION_GRAVE", KURIBOH)},POS_FACEUP,REASON_EFFECT)`,
    { ...FIELD, you: { ...FIELD.you, gy: [KURIBOH] } },
  ),
  ...moment(
    "a monster Summoned from the GY",
    { k: "card_moves", side: "you", moved_from: "gy", moved_to: "field" },
    `Duel.SpecialSummon(${at(0, "LOCATION_GRAVE", CELTIC)},0,0,0,false,false,POS_FACEUP)`,
    `Duel.SpecialSummon(${at(0, "LOCATION_HAND", KURIBOH)},0,0,0,false,false,POS_FACEUP)`,
    { you: { gy: [CELTIC], hand: [KURIBOH] } },
  ),
  ...moment(
    "a monster moved, not one that stays on the field",
    {
      k: "card_moves",
      side: "you",
      moved_from: "any",
      moved_to: "any",
      cards: { kind: "monster" }, // the Spell that causes the event moves too
    },
    `Duel.SendtoDeck(${at(0, "LOCATION_GRAVE", KURIBOH)},nil,2,REASON_EFFECT)`,
    `Duel.GetControl(${at(0, "LOCATION_MZONE", CELTIC)},1)`,
    { ...FIELD, you: { ...FIELD.you, gy: [KURIBOH] } },
  ),
  ...moment(
    "discarded, a monster",
    { k: "discarded", side: "you", cards: { kind: "monster" } },
    `Duel.SendtoGrave(${at(0, "LOCATION_HAND", KURIBOH)},REASON_EFFECT|REASON_DISCARD)`,
    `Duel.SendtoGrave(${at(0, "LOCATION_HAND", POT)},REASON_EFFECT|REASON_DISCARD)`,
    { you: { hand: [KURIBOH, POT] } },
  ),
  ...moment(
    "c:returned_to_deck",
    { k: "c:returned_to_deck", kind: "monster" },
    `Duel.SendtoDeck(${at(0, "LOCATION_GRAVE", CELTIC)},nil,2,REASON_EFFECT)`,
    `Duel.SendtoDeck(${at(0, "LOCATION_GRAVE", POT)},nil,2,REASON_EFFECT)`,
    { you: { gy: [POT, CELTIC] } },
  ),
  ...moment(
    "c:control_changes",
    { k: "c:control_changes" },
    `Duel.GetControl(${at(1, "LOCATION_MZONE", CELTIC)},0)`,
    `Duel.GetControl(${at(0, "LOCATION_MZONE", CELTIC)},1)`,
    FIELD,
  ),
  ...moment(
    "c:position_changed",
    { k: "c:position_changed" },
    `Duel.ChangePosition(${at(0, "LOCATION_MZONE", CELTIC)},POS_FACEUP_DEFENSE)`,
    `Duel.ChangePosition(${at(1, "LOCATION_MZONE", CELTIC)},POS_FACEUP_DEFENSE)`,
    FIELD,
  ),
  ...moment(
    "c:searched_from_deck",
    { k: "c:searched_from_deck" },
    `Duel.SendtoHand(${at(0, "LOCATION_DECK", CELTIC)},nil,REASON_EFFECT)`,
    "Duel.Draw(0,1,REASON_EFFECT)",
    { you: { deck: [CELTIC] } },
  ),
  ...moment(
    "c:lp_paid",
    { k: "c:lp_paid", n: 200 },
    "Duel.PayLPCost(0,200)",
    "Duel.PayLPCost(0,100)",
  ),
  ...moment(
    "c:rolled",
    { k: "c:rolled", what: "die" },
    "Duel.TossDice(0,1)",
    "Duel.TossCoin(0,1)",
  ),
  ...moment(
    "c:used_as_material",
    { k: "c:used_as_material", summon: "ritual" },
    `Duel.RaiseEvent(Duel.GetFieldGroup(0,LOCATION_GRAVE,0),EVENT_BE_MATERIAL,nil,REASON_RITUAL,0,0,0)`,
    `Duel.RaiseEvent(Duel.GetFieldGroup(0,LOCATION_GRAVE,0),EVENT_BE_MATERIAL,nil,REASON_FUSION,0,0,0)`,
    { lua: destroy(0, CELTIC), you: { monsters: [CELTIC] } },
  ),
  {
    name: "c:becomes_target",
    relic: [
      {
        when: { k: "c:becomes_target", by: "attack" },
        do: [{ k: "gain_lp", n: 5000 }],
      },
    ],
    you: { monsters: [CELTIC] },
    opponent: { monsters: [BLUE_EYES] },
    until: (e) => e.turn > 3 && e.lp[0] > START,
    answer: (e, p) =>
      p.type === M.SELECT_IDLECMD && p.player === 1 && p.to_bp
        ? { type: R.SELECT_IDLECMD, action: 6, index: null }
        : p.type === M.SELECT_BATTLECMD && p.player === 1 && p.attacks.length
          ? { type: R.SELECT_BATTLECMD, action: 1, index: 0 }
          : null,
    expect: ({ after }) => after.you.lp > START,
  },
  ...["draw", "main1", "main2", "battle_start", "battle_end"].map((phase) => ({
    name: `phase ${phase}`,
    relic: [{ when: { k: "phase", whose: "you", phase }, do: [GAIN] }],
    you: { monsters: [BLUE_EYES] },
    until: (e) => e.turn >= 4,
    answer: (e, p) =>
      e.turn === 3 && p.type === M.SELECT_BATTLECMD && p.to_m2
        ? { type: R.SELECT_BATTLECMD, action: 2, index: null }
        : null,
    // at most once in each of your turns 1, 3 and 5
    expect: ({ after }) =>
      after.you.lp >= START + 1000 && after.you.lp <= START + 3000,
  })),
];

const ACTIONS = [
  once(
    "destroy 2 chosen Warriors",
    { k: "destroy_random", many: 2, pick: "chosen", cards: WARRIOR },
    {
      opponent: { monsters: [CELTIC, CELTIC, BLUE_EYES] },
      expect: ({ after }) =>
        after.opp.monsters.length === 1 && has(after.opp.monsters, BLUE_EYES),
    },
  ),
  once(
    "destroy from either side",
    { k: "destroy_choose", from_side: "both", many: 2 },
    {
      you: { monsters: [CELTIC] },
      opponent: { monsters: [KURIBOH] },
      expect: ({ after }) =>
        !after.you.monsters.length && !after.opp.monsters.length,
    },
  ),
  once(
    "banish face-down",
    { k: "banish_choose", to: "banish_down" },
    {
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) =>
        after.opp.banished[0]?.position === 10 ||
        after.opp.banished[0]?.position === 8,
    },
  ),
  once(
    "return to the bottom of the Deck",
    { k: "bounce_choose", to: "deckbottom" },
    {
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => has(after.opp.deck, CELTIC),
    },
  ),
  once(
    "add 2 random Warriors",
    { k: "search_deck", many: 2, cards: WARRIOR },
    {
      you: { deck: [CELTIC, CELTIC, CELTIC] },
      expect: ({ after }) => after.you.hand.length >= 3,
    },
  ),
  once(
    "revive 2 in Defense Position",
    { k: "revive_choose", many: 2, position: "defense" },
    {
      you: { gy: [CELTIC, BLUE_EYES] },
      expect: ({ after }) =>
        after.you.monsters.length === 2 &&
        after.you.monsters.every((c) => c.position === 4),
    },
  ),
  once(
    "discard a chosen monster",
    {
      k: "discard_random",
      pick: "chosen",
      cards: { kind: "monster", race: "Fiend" },
    },
    {
      you: { hand: [POT, KURIBOH] },
      expect: ({ after }) =>
        has(after.you.gy, KURIBOH) && has(after.you.hand, POT),
    },
  ),
  once(
    "give control",
    { k: "destroy_own_random", to: "give" },
    {
      you: { monsters: [CELTIC] },
      expect: ({ after }) => has(after.opp.monsters, CELTIC),
    },
  ),
  once(
    "lower the ATK of Dragons only",
    { k: "weaken_atk", n: 500, monster: DRAGON },
    {
      ...FIELD,
      expect: ({ after }) =>
        after.opp.monsters.find((c) => c.code === BLUE_EYES).attack === 2500 &&
        after.opp.monsters.find((c) => c.code === CELTIC).attack === 1400,
    },
  ),
  once(
    "a filter on your monsters",
    { k: "boost_atk", n: 500, monster: { attr: "EARTH", level_max: 4 } },
    {
      ...FIELD,
      expect: ({ after }) =>
        after.you.monsters.find((c) => c.code === CELTIC).attack === 1900 &&
        after.you.monsters.find((c) => c.code === BLUE_EYES).attack === 3000,
    },
  ),
];

const PAYING = [
  once('a relic cost for a "you can" effect', GAIN, {
    if: [YOU_MAY, { k: "cost_discard", n: 1, cards: { kind: "spell" } }],
    you: { hand: [POT, KURIBOH] },
    expect: (r) => lp(9000)(r) && has(r.after.you.gy, POT),
  }),
  once("a cost that cannot be paid is not asked for", GAIN, {
    if: [YOU_MAY, { k: "cost_discard", n: 1, cards: { kind: "trap" } }],
    you: { hand: [POT, KURIBOH] },
    expect: (r) =>
      lp(START)(r) && !r.prompts.some((p) => p.type === M.SELECT_YESNO),
  }),
  once(
    "pay LP",
    { k: "draw", n: 1 },
    { if: [YOU_MAY, { k: "cost_lp", n: 700 }], expect: lp(7300) },
  ),
  ...[
    [
      { k: "c:reveal_cards" },
      { hand: [KURIBOH] },
      ({ after }) => has(after.you.hand, KURIBOH),
    ],
    [
      { k: "c:return_yours" },
      { monsters: [CELTIC] },
      ({ after }) => has(after.you.hand, CELTIC),
    ],
    [
      { k: "c:shuffle_gy" },
      { gy: [CELTIC] },
      ({ after }) => !after.you.gy.length,
    ],
    [
      { k: "c:send_from_deck", codes: [CELTIC], names: ["Celtic Guardian"] },
      { deck: [CELTIC] },
      ({ after }) => has(after.you.gy, CELTIC),
    ],
    [
      { k: "c:banished_to_gy" },
      { banished: [CELTIC] },
      ({ after }) => has(after.you.gy, CELTIC),
    ],
    [
      { k: "c:hand_to_deck" },
      { hand: [KURIBOH] },
      ({ after }) => after.you.deck.length >= 40,
    ],
    [
      { k: "c:yours_to_defense" },
      { monsters: [CELTIC] },
      ({ after }) => after.you.monsters[0].position === 4,
    ],
  ].map(([cost, you, expect]) =>
    once(cost.k, GAIN, {
      if: [YOU_MAY, cost],
      you,
      expect: (r) => lp(9000)(r) && expect(r),
    }),
  ),
];

// The randomizer's own costs, each checked by what it leaves behind.
const OLD_COSTS = [
  once("c:lp", GAIN, {
    if: [YOU_MAY, { k: "c:lp", n: 300 }],
    expect: lp(8700),
  }),
  once("c:lp_half", GAIN, {
    if: [YOU_MAY, { k: "c:lp_half" }],
    expect: lp(5000),
  }),
  ...[
    [{ k: "c:discard", n: 1 }, { hand: [KURIBOH] }],
    [{ k: "c:discard_sel", n: 1, race: "Fiend" }, { hand: [KURIBOH] }],
    [{ k: "c:discard_hand_all" }, { hand: [KURIBOH] }],
    [
      { k: "c:tribute_sel", n: 1, race: "Fiend" },
      { monsters: [KURIBOH, CELTIC] },
    ],
  ].map(([cost, you]) =>
    once(cost.k, GAIN, {
      if: [YOU_MAY, cost],
      you,
      expect: (r) => lp(9000)(r) && has(r.after.you.gy, KURIBOH),
    }),
  ),
  once("c:mill_self", GAIN, {
    if: [YOU_MAY, { k: "c:mill_self", n: 2 }],
    expect: (r) => lp(9000)(r) && r.after.you.gy.length === 2,
  }),
  once("c:banish_gy", GAIN, {
    if: [YOU_MAY, { k: "c:banish_gy", n: 1 }],
    you: { gy: [CELTIC] },
    expect: (r) => lp(9000)(r) && has(r.after.you.banished, CELTIC),
  }),
];

const REPEATED = [
  {
    name: "up to 2 times per turn",
    relic: [
      {
        when: { k: "damage_taken" },
        if: [{ k: "once_per_turn", times: 2 }],
        do: [GAIN],
      },
    ],
    event: "for i=1,3 do Duel.Damage(0,10,REASON_EFFECT) end",
    expect: lp(START + 2000 - 30),
  },
  {
    name: "up to 2 times per duel",
    relic: [
      {
        when: { k: "damage_taken" },
        if: [{ k: "once_per_duel", times: 2 }],
        do: [GAIN],
      },
    ],
    event: "for i=1,3 do Duel.Damage(0,10,REASON_EFFECT) end",
    expect: lp(START + 2000 - 30),
  },
  once("toss 5 coins, 1 Heads needed", GAIN, {
    if: [{ k: "coin_heads", coins: 12, heads: 1 }],
    expect: lp(9000),
  }),
  once("toss 12 coins, all Heads needed", GAIN, {
    if: [{ k: "coin_heads", coins: 12, heads: 12 }],
    expect: lp(START),
  }),
  once(
    "and if you do, done",
    [{ k: "destroy_choose" }, { ...GAIN, link: "if_done" }],
    { opponent: { monsters: [CELTIC] }, expect: lp(9000) },
  ),
  once(
    "and if you do, not done",
    [{ k: "destroy_choose" }, { ...GAIN, link: "if_done" }],
    { expect: lp(START) },
  ),
];

const branch = (acts, more = {}) => ({ acts, ...more });
const RECOVER = { k: "recover", n: 1000 };
const DRAW = { k: "draw", n: 1 };
const pickOption = (place) => (e, p) =>
  p.type === M.SELECT_OPTION
    ? { type: R.SELECT_OPTION, index: Math.min(place, p.options.length - 1) }
    : null;
const CARD_BLOCKS = [
  once(
    "c:choose_effect",
    { k: "c:choose_effect", branches: [branch([DRAW]), branch([RECOVER])] },
    { answer: pickOption(1), expect: lp(9000) },
  ),
  once(
    "c:choose_effect with a cost and a card to choose",
    {
      k: "c:choose_effect",
      branches: [
        branch([RECOVER]),
        branch([{ k: "destroy_target_opp" }], { costs: [{ k: "lp", n: 500 }] }),
      ],
    },
    {
      opponent: { monsters: [CELTIC] },
      answer: pickOption(1),
      expect: (r) => lp(7500)(r) && !r.after.opp.monsters.length,
    },
  ),
  once(
    "c:choose_effect, both",
    {
      k: "c:choose_effect",
      pick: "both_if",
      both_conds: [{ k: "count_cards", n: 1, zone: "gy" }],
      branches: [branch([DRAW]), branch([RECOVER])],
    },
    {
      you: { gy: [CELTIC] },
      answer: pickOption(2),
      expect: (r) => lp(9000)(r) && r.after.you.hand.length >= 2,
    },
  ),
  once(
    "c:do_if",
    {
      k: "c:do_if",
      conds: [{ k: "all_yours_are", race: "Warrior" }],
      acts: [RECOVER],
    },
    { you: { monsters: [CELTIC] }, expect: lp(9000) },
  ),
  once(
    "c:do_later",
    { k: "c:do_later", when: "end_phase", acts: [RECOVER] },
    { until: (e) => e.turn >= 4, expect: ({ after }) => after.you.lp > START },
  ),
  once(
    "c:do_after_paying",
    { k: "c:do_after_paying", costs: [{ k: "reveal_cards" }], acts: [RECOVER] },
    { you: { hand: [KURIBOH] }, expect: lp(9000) },
  ),
  once(
    "c:opponent_can_stop",
    [{ k: "c:opponent_can_stop", how: "lp", n: 800 }, GAIN],
    { expect: (r) => lp(START)(r) && r.after.opp.lp === 7200 },
  ),
  once(
    "c:reveal_top_card",
    { k: "c:reveal_top_card", after: "hand", monster_acts: [RECOVER] },
    { expect: lp(9000) },
  ),
  once(
    "c:target_level",
    { k: "c:target_level", side: "you", amount: 9 },
    {
      relic: [
        { when: MAIN, do: [{ k: "c:target_level", side: "you", amount: 9 }] },
      ],
      you: { monsters: [CELTIC] },
      expect: ({ after }) => after.you.monsters[0].level === 9,
    },
  ),
  once(
    "c:equip_monster_from",
    { k: "c:equip_monster_from", gain: "its_atk" },
    {
      you: { monsters: [CELTIC] },
      opponent: { monsters: [BLUE_EYES] },
      expect: ({ after }) => after.you.monsters[0].attack === 4400,
    },
  ),
  once(
    "c:summon_total_level",
    { k: "c:summon_total_level", zone: "gy", total: 8 },
    {
      you: { gy: [CELTIC, CELTIC] },
      expect: ({ after }) => count(after.you.monsters, CELTIC) === 2,
    },
  ),
  once("c:count_cards", GAIN, {
    if: [{ k: "c:count_cards", n: 1, zone: "gy" }],
    you: { gy: [CELTIC] },
    expect: lp(9000),
  }),
  once(
    "c:excavate_cards",
    { k: "c:excavate_cards", dig: 3 },
    { expect: ({ after }) => after.you.hand.length === 2 },
  ),
  // The relic Brogrammist could not build (Discord, Dec 30): Tribute a WATER monster, see the hand, choose what goes.
  once(
    "c:discard_from_opp_hand for a WATER Tribute",
    { k: "c:discard_from_opp_hand" },
    {
      if: [YOU_MAY, { k: "c:tribute_sel", n: 1, attr: "WATER" }],
      you: { monsters: [MOTHER_GRIZZLY, CELTIC] },
      opponent: { hand: [KURIBOH, BLUE_EYES, POT] },
      answer: (e, prompt) => {
        const index = (prompt.selects || []).findIndex(
          (card) => card.code === BLUE_EYES,
        );
        return prompt.type === M.SELECT_CARD && index >= 0
          ? { type: R.SELECT_CARD, indicies: [index] }
          : null;
      },
      expect: ({ after }) =>
        has(after.you.gy, MOTHER_GRIZZLY) &&
        has(after.you.monsters, CELTIC) &&
        has(after.opp.gy, BLUE_EYES) &&
        count(after.opp.hand, KURIBOH) + count(after.opp.hand, POT) === 2,
    },
  ),
  // the blocks of Dec 31, 2026 in relics
  ...moment(
    "c:lp_moves",
    { k: "c:lp_moves", who: "opp", what: "effect", n: 500 },
    "Duel.Damage(1,500,REASON_EFFECT)",
    "Duel.Damage(1,400,REASON_EFFECT)",
  ),
  ...moment(
    "c:cards_drawn",
    { k: "c:cards_drawn", who: "opp" },
    "Duel.Draw(1,1,REASON_EFFECT)",
    "Duel.Draw(0,1,REASON_EFFECT)",
  ),
  ...["NEGATED", "DISABLED"].flatMap((event) =>
    moment(
      `c:activation_negated ${event}`,
      { k: "c:activation_negated", kind: "spell" },
      `Duel.RaiseEvent(e:GetHandler(),EVENT_CHAIN_${event},e,0,0,0,1)`,
      `Duel.RaiseEvent(e:GetHandler(),EVENT_CHAIN_${event},e,0,1,1,1)`,
    ),
  ),
  ...moment(
    "c:yours_destroys",
    { k: "c:yours_destroys", by: "effect", kind: "spell" },
    destroy(1, CELTIC),
    destroy(0, KURIBOH),
    { you: { monsters: [KURIBOH] }, opponent: { monsters: [CELTIC] } },
  ),
  ...[
    ["attack", 9000],
    ["facedown", START],
  ].map(([on, amount]) => ({
    name: `c:attack_declared_on ${on}`,
    relic: [
      { when: { k: "c:attack_declared_on", side: "you", on }, do: [GAIN] },
    ],
    you: { monsters: [BLUE_EYES] },
    opponent: { monsters: [CELTIC] },
    moves: [() => ({ type: R.SELECT_IDLECMD, action: 6, index: 0 })],
    answer: (e, prompt) =>
      prompt.type === M.SELECT_BATTLECMD &&
      prompt.player === 0 &&
      prompt.attacks.length
        ? { type: R.SELECT_BATTLECMD, action: 1, index: 0 }
        : null,
    until: (e) => e.lp[1] < START || e.turn > 3,
    expect: lp(amount),
  })),
  once("c:lp_becomes", [{ k: "c:lp_becomes", who: "opp", n: 1234 }], {
    expect: ({ after }) => after.opp.lp === 1234,
  }),
  once("c:banish_deck_top", [{ k: "c:banish_deck_top", n: 3 }], {
    expect: ({ after }) => after.opp.banished.length === 3,
  }),
  once(
    "c:summon_ignoring",
    [{ k: "c:summon_ignoring", zone: "hand", race: "Dragon" }],
    {
      you: { hand: [BLUE_EYES] },
      expect: ({ after }) => has(after.you.monsters, BLUE_EYES),
    },
  ),
  {
    name: "c:gy_to_banish",
    relic: [
      {
        when: null,
        do: [{ k: "c:gy_to_banish", who: "you", kind: "monster" }],
      },
    ],
    you: { monsters: [CELTIC] },
    event: destroy(0, CELTIC),
    expect: ({ after }) => has(after.you.banished, CELTIC),
  },
  {
    name: "c:cards_protected",
    relic: [{ when: null, do: [{ k: "c:cards_protected", race: "Warrior" }] }],
    you: { monsters: [CELTIC] },
    event: destroy(0, CELTIC),
    expect: ({ after }) => has(after.you.monsters, CELTIC),
  },
  {
    name: "c:no_activations_of",
    relic: [
      {
        when: null,
        do: [{ k: "c:no_activations_of", who: "you", kind: "spell" }],
      },
    ],
    you: { hand: [POT] },
    moves: [POT],
    expect: ({ after }) => has(after.you.hand, POT),
  },
  {
    name: "c:normal_summon_free",
    relic: [
      { when: null, do: [{ k: "c:normal_summon_free", race: "Dragon" }] },
    ],
    you: { hand: [BLUE_EYES] },
    moves: [
      (e, prompt) => ({
        type: R.SELECT_IDLECMD,
        action: 0,
        index: prompt.summons.findIndex((card) => card.code === BLUE_EYES),
      }),
    ],
    expect: ({ after }) => has(after.you.monsters, BLUE_EYES),
  },
  {
    name: "c:activations_per_turn",
    relic: [
      {
        when: null,
        do: [{ k: "c:activations_per_turn", card: "spell", n: 1 }],
      },
    ],
    you: { hand: [POT, POT] },
    moves: [POT, POT],
    expect: ({ after }) => count(after.you.hand, POT) === 1,
  },
  {
    name: "c:special_summons_per_turn",
    relic: [{ when: null, do: [{ k: "c:special_summons_per_turn", n: 1 }] }],
    you: { hand: [83764718, 83764718], gy: [CELTIC, CELTIC] },
    moves: [83764718, 83764718],
    expect: ({ after }) => count(after.you.monsters, CELTIC) === 1,
  },
  {
    name: "c:pay_lp_to",
    relic: [
      { when: null, do: [{ k: "c:pay_lp_to", what: "activate", n: 600 }] },
    ],
    you: { hand: [POT] },
    moves: [POT],
    expect: lp(7400),
  },
  {
    name: "c:pay_lp_to Special Summon",
    relic: [{ when: null, do: [{ k: "c:pay_lp_to", what: "summon", n: 600 }] }],
    you: { hand: [83764718], gy: [CELTIC] },
    moves: [83764718],
    expect: lp(7400),
  },
];

export const RELIC_CASES = [
  ...MOMENTS,
  ...ACTIONS,
  ...PAYING,
  ...OLD_COSTS,
  ...REPEATED,
  ...CARD_BLOCKS,
];
