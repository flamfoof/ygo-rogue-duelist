// Duels for what modders asked for on Discord up to Jan 1, 2027: exact ATK/DEF, cards that mention a card, more kinds of
// monster, more moments for "Do this later" (and this card coming back in it), total Levels, a monster as a Continuous
// Spell, and an Equip Spell that banishes. mod_block_cases.mjs gives the shared helpers and adds these to its cases.
import { I, M, R, TEST_CARD } from "./block_duel.mjs";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend, 300/200
const TYPHOON = 5318639; // Quick-Play Spell
const MIRROR_FORCE = 44095762; // Normal Trap
const SOLDIER = 5405694; // Ritual Monster "Black Luster Soldier"
const BLACK_LUSTER_RITUAL = 55761792; // Ritual Spell that names Black Luster Soldier
const START = 8000;
const HAND = [TEST_CARD];
const GAIN = { k: "recover", n: 1000 };
// Gains LP when a Continuous Spell is in your Spell & Trap Zone.
const IF_CONTINUOUS_SPELL = {
  k: "do_if",
  conds: [
    { k: "count_cards", n: 1, zone: "st", kind: "spell", stype: "continuous" },
  ],
  acts: [GAIN],
};
const SOLDIER_NAMED = {
  mentions: SOLDIER,
  mentions_name: "Black Luster Soldier",
};
const has = (cards, code) => cards.some((card) => card.code === code);
const at = (player, location, code) =>
  `Duel.GetMatchingGroup(Card.IsCode,${player},${location},0,nil,${code}):GetFirst()`;
const destroyThis = `Duel.Destroy(${at(0, "LOCATION_MZONE", TEST_CARD)},REASON_EFFECT)`;
// In this turn's End Phase, the test card leaves the GY and comes back to it: it is no longer the same card there.
const leavesAndReturns = `local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
  e:SetCode(EVENT_PHASE+PHASE_END) e:SetCountLimit(1) e:SetOperation(function(e)
    local c=${at(0, "LOCATION_GRAVE", TEST_CARD)}
    Duel.Remove(c,POS_FACEUP,REASON_RULE) Duel.SendtoGrave(c,REASON_RULE) e:Reset()
  end) Duel.RegisterEffect(e,0)`;
// Makes your Celtic Guardian another kind of monster: the game's own cards have no Tuner or Xyz Monster.
const becomes = (type) => `local c=${at(0, "LOCATION_MZONE", CELTIC)}
  local e=Effect.CreateEffect(c) e:SetType(EFFECT_TYPE_SINGLE) e:SetCode(EFFECT_ADD_TYPE) e:SetValue(${type}) c:RegisterEffect(e)`;

// Uses the test card's effect when the game offers it.
const useThis = (e, prompt) => {
  if (prompt.type !== M.SELECT_CHAIN || prompt.player !== 0) return null;
  const index = prompt.selects.findIndex((card) => card.code === TEST_CARD);
  return index < 0 ? null : { type: R.SELECT_CHAIN, index };
};

// "Do this later" used on turn 3, your turn: the LP must have risen when `turn` first asks something, and not before.
// An End Phase asks nothing, so it is seen on the turn after it.
const later = (when, turn, more = {}) => ({
  name: `do_later [when=${when}]`,
  effect: { acts: [{ k: "do_later", when, acts: [GAIN], ...more }] },
  you: { hand: HAND },
  until: (e) => e.lp[0] > START || e.turn > turn,
  expect: ({ after }) => after.you.lp > START && after.turn === turn,
});
// The same, made in your Standby Phase of turn 5 by a Continuous Spell.
const madeInStandby = (when, turn) => ({
  name: `do_later [when=${when}], made in your Standby Phase`,
  slot: "s_cont",
  effect: {
    conds: [{ k: "standby_mandatory" }],
    acts: [{ k: "do_later", when, acts: [GAIN] }],
  },
  you: { hand: HAND },
  until: (e) => e.lp[0] > START || e.turn > turn,
  expect: ({ after }) => after.you.lp > START && after.turn === turn,
});
// More than the battle damage of the turns until then.
const GAIN_MUCH = { ...GAIN, n: 5000 };
// Used on turn 3: `who` loses their hand as their 2nd End Phase after it ends, just before turn `turn`.
const losesHand = (who, when, turn) => ({
  name: `do_later [when=${when}], discard_whole_hand [who=${who}]`,
  effect: {
    acts: [
      {
        k: "do_later",
        when,
        turns: 2,
        acts: [{ k: "discard_whole_hand", who }, GAIN_MUCH],
      },
    ],
  },
  you: { hand: [TEST_CARD, BLUE_EYES, SOLDIER] },
  opponent: { hand: [BLUE_EYES, SOLDIER] },
  until: (e) => e.lp[0] > START || e.turn > turn,
  expect: ({ after }) => {
    const [loser, other] =
      who === "you" ? [after.you, after.opp] : [after.opp, after.you];
    return (
      after.turn === turn &&
      loser.hand.length === 0 &&
      has(loser.gy, BLUE_EYES) &&
      has(loser.gy, SOLDIER) &&
      other.hand.length > 0
    );
  },
});
// "discard_whole_hand" at once. lost: whose hands are gone.
const discards = (who, lost) => ({
  name: `discard_whole_hand [who=${who}], at once`,
  effect: { acts: [{ k: "discard_whole_hand", who }] },
  you: { hand: [TEST_CARD, CELTIC] },
  opponent: { hand: [KURIBOH, TYPHOON] },
  expect: ({ after }) =>
    (after.you.hand.length === 0) === lost.includes("you") &&
    (after.opp.hand.length === 0) === lost.includes("opp"),
});
// A monster that, when destroyed, comes back in your next Standby Phase, then destroys all Spells and Traps.
const phoenix = (name, event, expect) => ({
  name,
  slot: "m_main",
  effect: {
    conds: [{ k: "destroyed_not_battle" }],
    acts: [
      {
        k: "do_later",
        when: "your_standby",
        acts: [{ k: "ss_self_gy" }, { k: "destroy_all_st" }],
      },
    ],
  },
  you: { monsters: [TEST_CARD] },
  opponent: { spells: [MIRROR_FORCE] },
  event,
  answer: useThis,
  until: (e) => e.turn >= 5 && e.pending?.type === M.SELECT_IDLECMD,
  expect,
});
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

export const discordCases = ({ condition, act, always }) => [
  ...condition(
    { k: "count_cards", how: "least", n: 1, zone: "mzone", atk_eq: 1400 },
    { you: { monsters: [CELTIC] } },
    { you: { monsters: [BLUE_EYES, KURIBOH] } },
  ),
  ...condition(
    { k: "count_cards", how: "least", n: 1, zone: "gy", def_eq: 200 },
    { you: { gy: [KURIBOH] } },
    { you: { gy: [CELTIC, MIRROR_FORCE] } },
  ),
  ...condition(
    { k: "count_cards", how: "least", n: 1, zone: "gy", ...SOLDIER_NAMED },
    { you: { gy: [BLACK_LUSTER_RITUAL] } },
    { you: { gy: [TYPHOON, CELTIC] } },
  ),
  ...[
    ["tuner", "TYPE_TUNER"],
    ["synchro", "TYPE_SYNCHRO"],
    ["xyz", "TYPE_XYZ"],
    ["pendulum", "TYPE_PENDULUM"],
    ["link", "TYPE_LINK"],
    ["gemini", "TYPE_GEMINI"],
  ].flatMap(([frame, type]) =>
    condition(
      { k: "count_cards", how: "least", n: 1, zone: "mzone", frame },
      { you: { monsters: [CELTIC] }, lua: becomes(type) },
      { you: { monsters: [CELTIC] } },
    ),
  ),
  ...condition(
    { k: "total_stat", stat: "Level", zone: "gy", how: "least", n: 12 },
    { you: { gy: [BLUE_EYES, CELTIC, TYPHOON] } },
    { you: { gy: [BLUE_EYES, KURIBOH] } },
  ),
  ...condition(
    { k: "total_stat", stat: "Level", how: "higher" },
    { you: { monsters: [BLUE_EYES] }, opponent: { monsters: [CELTIC] } },
    { you: { monsters: [CELTIC] }, opponent: { monsters: [BLUE_EYES] } },
  ),
  ...condition(
    { k: "total_stat", stat: "ATK", zone: "banished", how: "lower" },
    { opponent: { banished: [CELTIC] } },
    { you: { banished: [CELTIC] } },
  ),
  {
    name: "set_spell_traps, a card that mentions a card",
    ...act({ k: "set_spell_traps", zone: "deck", ...SOLDIER_NAMED }),
    you: { hand: HAND, deck: [TYPHOON, BLACK_LUSTER_RITUAL, MIRROR_FORCE] },
    expect: ({ after }) => has(after.you.spells, BLACK_LUSTER_RITUAL),
  },
  later("your_next_standby", 5),
  madeInStandby("your_next_standby", 7),
  // Mods made before Jan 2, 2027 saved "your_standby": it stays the phase it is made in.
  later("your_standby", 5),
  madeInStandby("your_standby", 5),
  later("next_standby", 4),
  later("opp_standby", 4),
  later("your_turn", 5),
  later("your_end", 4),
  later("opp_end", 5),
  later("turns_later", 6, { turns: 2 }),
  later("your_nth_end", 4, { turns: 1 }),
  later("your_nth_end", 6, { turns: 2 }),
  later("opp_nth_end", 7, { turns: 2, acts: [GAIN_MUCH] }),
  losesHand("you", "your_nth_end", 6),
  losesHand("opp", "opp_nth_end", 7),
  discards("you", ["you"]),
  discards("opp", ["opp"]),
  discards("both", ["you", "opp"]),
  {
    name: "discard_whole_hand, nothing to discard",
    effect: { acts: [{ k: "discard_whole_hand", who: "opp" }] },
    you: { hand: HAND },
    expect: (r) => r.before.opp.hand.length === 0 && !r.offered,
  },
  phoenix(
    "do_later, this card comes back from the GY",
    destroyThis,
    ({ after }) =>
      has(after.you.monsters, TEST_CARD) && has(after.opp.gy, MIRROR_FORCE),
  ),
  phoenix(
    "do_later, this card left the GY",
    `${destroyThis} ${leavesAndReturns}`,
    ({ after }) =>
      has(after.you.gy, TEST_CARD) && !has(after.you.monsters, TEST_CARD),
  ),
  {
    name: "place_as_spell, this card",
    slot: "m_main",
    effect: { acts: [{ k: "place_as_spell" }, IF_CONTINUOUS_SPELL] },
    you: { monsters: [TEST_CARD] },
    expect: ({ after }) =>
      has(after.you.spells, TEST_CARD) && after.you.lp === START + GAIN.n,
  },
  ...[
    ["hand", { hand: [TEST_CARD, CELTIC] }],
    ["mzone", { hand: HAND, monsters: [CELTIC] }],
  ].map(([zone, you]) => ({
    name: `place_as_spell [zone=${zone}]`,
    ...act({ k: "place_as_spell", zone, race: "Warrior" }),
    you,
    expect: ({ after }) => has(after.you.spells, CELTIC),
  })),
  ...[
    [CELTIC, KURIBOH, true],
    [KURIBOH, CELTIC, false],
  ].map(([mine, theirs, banishes]) => ({
    name: `equip_battle_banish, ${banishes ? "wins" : "loses"} the battle`,
    slot: "s_equip",
    effects: [always({ k: "equip_battle_banish" })],
    you: { hand: HAND, monsters: [mine] },
    opponent: { monsters: [theirs] },
    moves: ["activate", battlePhase],
    answer: attack,
    until: (e) => e.turn >= 4,
    expect: ({ after }) => has(after.opp.banished, theirs) === banishes,
  })),
];
