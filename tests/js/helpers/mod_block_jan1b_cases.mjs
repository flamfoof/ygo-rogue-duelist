// Duels for the blocks added on Jan 1, 2027 after cards released later than the game's own: steps about "those cards",
// what players cannot do for a time, and Union Monsters' bonuses. mod_block_cases.mjs adds these to its cases.
import { I, L, LEVER, M, R, TEST_CARD } from "./block_duel.mjs";

const BLUE_EYES = 89631139; // Level 8 LIGHT Dragon, 3000/2500
const DARK_MAGICIAN = 46986414; // Level 7 DARK Spellcaster, 2500/2100
const CELTIC = 91152256; // Level 4 EARTH Warrior, 1400/1200
const KURIBOH = 40640057; // Level 1 DARK Fiend, 300/200
const MAN_EATER_BUG = 54652250; // Level 2 EARTH Insect, Effect Monster
const X_HEAD = 62651957; // Level 4 LIGHT Machine, 1800/1500
const Y_DRAGON = 65622692; // Union Monster that equips to X-Head Cannon
const POT = 55144522; // Normal Spell: draw 2
const TYPHOON = 5318639; // Quick-Play Spell
const MIRROR_FORCE = 44095762; // Normal Trap
const MESSENGER = 44656491; // Continuous Spell
const START = 8000;
const HAND = [TEST_CARD];
const DRAW = { k: "draw", n: 1 };
const GAIN = { k: "recover", n: 1000 };
const FACE_DOWN = 10;
const codes = (cards) => cards.map((card) => card.code);
const has = (cards, code) => codes(cards).includes(code);
const find = (cards, code) => cards.find((card) => card.code === code);
const at = (player, location, code) =>
  `Duel.GetMatchingGroup(Card.IsCode,${player},${location},0,nil,${code}):GetFirst()`;
const destroyTheirs = {
  k: "move_select",
  to: "destroy",
  side: "opp",
  zone: "mzone",
  n: 1,
};
const reviveOne = { k: "summon_ignoring", zone: "gy", n: 1 };
const onField = (player, location, code) =>
  `${at(player, `LOCATION_${location}`, code)}`;

const toBattle = () => ({ type: R.SELECT_IDLECMD, action: I.TO_BP, index: 0 });
const attackWith = (code) => (e, prompt) => {
  if (prompt.type !== M.SELECT_BATTLECMD || prompt.player !== 0) return null;
  const index = prompt.attacks.findIndex((card) => card.code === code);
  return index < 0 ? null : { type: R.SELECT_BATTLECMD, action: 1, index };
};
// The test card's own trigger effect, wherever the card went.
const chainTestCard = (e, prompt) => {
  if (prompt.type !== M.SELECT_CHAIN || prompt.player !== 0) return null;
  const index = prompt.selects.findIndex((card) => card.code === TEST_CARD);
  return index < 0 ? null : { type: R.SELECT_CHAIN, index };
};
const specialSummonTest = (e, prompt) => {
  const index = prompt.special_summons.findIndex(
    (card) => card.code === TEST_CARD,
  );
  return index < 0
    ? null
    : { type: R.SELECT_IDLECMD, action: I.SELECT_SPECIAL_SUMMON, index };
};
// What the event tried did not happen: no card came to the hand or field, or was banished.
const nothingHappened = ({ before, after }) =>
  after.you.deck.length === before.you.deck.length &&
  after.you.monsters.length === 0 &&
  has(after.you.gy, CELTIC);
// Every Spell effect is negated as it resolves, unless a rule says it cannot be.
const negatesEverything = `local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
  e:SetCode(EVENT_CHAIN_SOLVING) e:SetOperation(function(_,_,_,_,ev) Duel.NegateEffect(ev) end) Duel.RegisterEffect(e,1)`;
// Lua that equips your monster with this code to your Celtic Guardian as turn 3 starts.
const equipToCeltic = (
  code,
) => `local c=${onField(0, "MZONE", code)} local t=${onField(0, "MZONE", CELTIC)}
  Duel.Equip(0,c,t) local e=Effect.CreateEffect(c) e:SetType(EFFECT_TYPE_SINGLE) e:SetCode(EFFECT_EQUIP_LIMIT)
  e:SetValue(1) e:SetReset(RESET_EVENT|RESETS_STANDARD) c:RegisterEffect(e)`;
const union = (name, piece, rest) => ({
  name,
  slot: "m_main",
  effect: { kind: "continuous", acts: [piece] },
  lua: equipToCeltic(TEST_CARD),
  passive: true,
  ...rest,
  you: { monsters: [TEST_CARD, CELTIC], ...rest.you },
});
// Whether the engine gives your Celtic Guardian an effect of this code: read by a Lua line that gains LP if so.
const unionHas = (ability, test) =>
  union(
    `union_ability ${ability}`,
    { k: "union_ability", ability },
    {
      passive: false,
      event: `local c=${onField(0, "MZONE", CELTIC)} if ${test} then Duel.Recover(0,1000,REASON_EFFECT) end`,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
  );

export const laterCardCases = ({ condition, act, always, moment }) => {
  const lasting = (piece) => ({ slot: "m_main", effect: always(piece) });
  return [
    // ---- those cards
    {
      name: "move_those, destroyed then banished",
      effect: { acts: [destroyTheirs, { k: "move_those", to: "banish" }] },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => has(after.opp.banished, CELTIC),
    },
    {
      name: "move_those, destroyed then Special Summoned to your field",
      effect: { acts: [destroyTheirs, { k: "move_those", to: "summon" }] },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => has(after.you.monsters, CELTIC),
    },
    {
      name: "those_are, holds",
      effect: {
        acts: [
          destroyTheirs,
          {
            k: "do_if",
            conds: [{ k: "those_are", race: "Warrior" }],
            acts: [GAIN],
          },
        ],
      },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    {
      name: "those_are, does not hold",
      effect: {
        acts: [
          destroyTheirs,
          {
            k: "do_if",
            conds: [{ k: "those_are", race: "Dragon" }],
            acts: [GAIN],
          },
        ],
      },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) =>
        after.you.lp === START && has(after.opp.gy, CELTIC),
    },
    {
      name: "lp_by_those, damage",
      effect: { acts: [destroyTheirs, { k: "lp_by_those" }] },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => after.opp.lp === START - 1400,
    },
    {
      name: "per_those, draw",
      effect: {
        acts: [
          { ...destroyTheirs, n: 2 },
          { k: "per_those", what: "draw" },
        ],
      },
      you: { hand: HAND },
      opponent: { monsters: [CELTIC, KURIBOH] },
      expect: ({ before, after }) =>
        after.you.deck.length === before.you.deck.length - 2,
    },
    {
      name: "stats_of_those",
      effect: {
        acts: [reviveOne, { k: "stats_of_those", amount: 700 }],
      },
      you: { hand: HAND, gy: [CELTIC] },
      expect: ({ after }) => find(after.you.monsters, CELTIC)?.attack === 2100,
    },
    {
      name: "negate_those",
      effect: { acts: [reviveOne, { k: "negate_those" }, GAIN] },
      you: { hand: HAND, gy: [MAN_EATER_BUG] },
      expect: ({ after, e }) =>
        after.you.lp === START + 1000 &&
        has(after.you.monsters, MAN_EATER_BUG) &&
        e.errors.length === 0,
    },
    {
      name: "those_cannot attack",
      effect: {
        acts: [reviveOne, { k: "those_cannot", what: "attack" }],
      },
      you: { hand: HAND, gy: [CELTIC] },
      moves: ["activate", toBattle],
      answer: attackWith(CELTIC),
      expect: ({ after }) =>
        has(after.you.monsters, CELTIC) && after.opp.lp === START,
    },
    {
      name: "those_leave_later",
      effect: {
        acts: [reviveOne, { k: "those_leave_later", to: "banish" }],
      },
      you: { hand: HAND, gy: [CELTIC] },
      until: (e) => e.turn > 3,
      expect: ({ after }) => has(after.you.banished, CELTIC),
    },
    // ---- moments
    ...moment(
      { k: "is_tributed", which: "yours", race: "Warrior" },
      `Duel.Release(${onField(0, "MZONE", CELTIC)},REASON_EFFECT)`,
      {
        board: { you: { monsters: [CELTIC, KURIBOH] } },
        never: `Duel.Release(${onField(0, "MZONE", KURIBOH)},REASON_EFFECT)`,
      },
    ),
    {
      name: "is_tributed, this card",
      slot: "m_main",
      effect: { conds: [{ k: "is_tributed" }], acts: [GAIN] },
      you: { monsters: [TEST_CARD] },
      event: `Duel.Release(${onField(0, "MZONE", TEST_CARD)},REASON_COST)`,
      answer: chainTestCard,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    ...moment(
      { k: "leaves_by_opponent", which: "yours" },
      `Duel.SendtoHand(${onField(0, "MZONE", CELTIC)},nil,REASON_EFFECT,1)`,
      {
        board: { you: { monsters: [CELTIC] } },
        never: `Duel.SendtoHand(${onField(0, "MZONE", CELTIC)},nil,REASON_EFFECT)`,
      },
    ),
    {
      name: "leaves_by_opponent, this card",
      slot: "m_main",
      effect: { conds: [{ k: "leaves_by_opponent" }], acts: [GAIN] },
      you: { monsters: [TEST_CARD] },
      event: `Duel.SendtoGrave(${onField(0, "MZONE", TEST_CARD)},REASON_EFFECT,PLAYER_NONE,1)`,
      answer: chainTestCard,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    {
      name: "summoned_by_effect_of",
      slot: "m_main",
      effect: {
        conds: [{ k: "summoned_by_effect_of", kind: "spell" }],
        acts: [GAIN],
      },
      you: { gy: [TEST_CARD] },
      event: `Duel.SpecialSummon(${at(0, "LOCATION_GRAVE", TEST_CARD)},0,0,0,false,false,POS_FACEUP)`,
      answer: chainTestCard,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    ...moment(
      { k: "card_is_set", who: "you" },
      `Duel.SSet(0,${at(0, "LOCATION_HAND", MIRROR_FORCE)})`,
      {
        board: { you: { hand: [MIRROR_FORCE] } },
        never: "Duel.Draw(0,1,REASON_EFFECT)",
      },
    ),
    // ---- conditions
    ...condition(
      { k: "no_duplicates", zone: "gy" },
      { you: { gy: [CELTIC, KURIBOH] } },
      { you: { gy: [CELTIC, CELTIC] } },
    ),
    ...["center", "edge"].map((place) => ({
      name: `this_in_zone ${place}`,
      slot: "m_main",
      effect: { conds: [{ k: "this_in_zone", place }], acts: [GAIN] },
      you: { monsters: [TEST_CARD] },
      lua: `Duel.MoveSequence(${onField(0, "MZONE", TEST_CARD)},2)`,
      expect: (r) => r.offered === (place === "center"),
    })),
    ...[0, 1].map((side) => ({
      name: `in_its_column ${side ? "holds" : "does not hold"}`,
      slot: "m_main",
      effect: { conds: [{ k: "in_its_column" }], acts: [GAIN] },
      you: { monsters: [TEST_CARD] },
      opponent: { monsters: [CELTIC] },
      lua: `Duel.MoveSequence(${onField(0, "MZONE", TEST_CARD)},3) Duel.MoveSequence(${onField(1, "MZONE", CELTIC)},${side ? 1 : 4})`,
      expect: (r) => r.offered === Boolean(side),
    })),
    ...condition(
      { k: "summoned_from_there", from: "gy" },
      {
        opponent: { gy: [CELTIC] },
        lua: `Duel.SpecialSummon(${at(1, "LOCATION_GRAVE", CELTIC)},0,1,1,false,false,POS_FACEUP)`,
      },
      { opponent: { monsters: [CELTIC] } },
    ),
    // ---- costs
    ...[
      ["deck_top", {}, 3],
      ["gy", { gy: [CELTIC, CELTIC, KURIBOH] }, 3],
    ].map(([place, you, n]) => ({
      name: `banish_facedown_cost ${place}`,
      effect: {
        costs: [{ k: "banish_facedown_cost", place, n }],
        acts: [GAIN],
      },
      you: { hand: HAND, ...you },
      expect: ({ after }) =>
        after.you.lp === START + 1000 && after.you.banished.length === n,
    })),
    ...["grave", "banish", "deck"].map((to) => ({
      name: `give_hand_or_field ${to}`,
      effect: {
        costs: [{ k: "give_hand_or_field", to, race: "Warrior" }],
        acts: [GAIN],
      },
      you: { hand: HAND, monsters: [CELTIC] },
      expect: ({ after }) =>
        after.you.lp === START + 1000 &&
        has(
          after.you[{ grave: "gy", banish: "banished", deck: "deck" }[to]],
          CELTIC,
        ),
    })),
    // ---- actions
    {
      name: "banish_until, gone",
      ...act({ k: "banish_until" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => has(after.opp.banished, CELTIC),
    },
    {
      name: "banish_until, back",
      ...act({ k: "banish_until" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      until: (e) => e.turn > 3,
      expect: ({ after }) => has(after.opp.monsters, CELTIC),
    },
    {
      name: "banish_until, back in your next Standby Phase",
      ...act({ k: "banish_until", when: "your_standby" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      until: (e) => e.turn >= 5 && e.pending?.type === M.SELECT_IDLECMD,
      expect: ({ after }) => has(after.opp.monsters, CELTIC),
    },
    {
      name: "banish_facedown",
      ...act({ k: "banish_facedown" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) =>
        after.opp.banished.length === 1 &&
        (after.opp.banished[0].position & FACE_DOWN) !== 0,
    },
    {
      name: "negate_all",
      effect: { acts: [{ k: "negate_all" }, GAIN] },
      you: { hand: HAND },
      opponent: { spells: [MESSENGER] },
      lua: `Duel.ChangePosition(${onField(1, "SZONE", MESSENGER)},POS_FACEUP)`,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    {
      name: "copy_monster",
      slot: "m_main",
      ...act({ k: "copy_monster", zone: "gy" }),
      you: { monsters: [TEST_CARD], gy: [MAN_EATER_BUG] },
      moves: ["activate", LEVER],
      event: `local c=Duel.GetMatchingGroup(nil,0,LOCATION_MZONE,0,nil):GetFirst() if c:IsCode(${MAN_EATER_BUG}) and c:IsHasEffect(EFFECT_CHANGE_CODE) then Duel.Recover(0,1000,REASON_EFFECT) end`,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    ...["grave", "facedown"].map((to) => ({
      name: `opponent_keeps ${to}`,
      ...act({ k: "opponent_keeps", to }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC, KURIBOH, BLUE_EYES] },
      expect: ({ after }) =>
        after.opp.monsters.length === 1 &&
        after.opp[to === "grave" ? "gy" : "banished"].length === 2,
    })),
    {
      name: "opponent_gives_up",
      ...act({ k: "opponent_gives_up", kind: "monster", n: 2 }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC, KURIBOH, BLUE_EYES] },
      expect: ({ after }) => after.opp.gy.length === 2,
    },
    {
      name: "silence_name",
      ...act({ k: "silence_name" }),
      you: { hand: HAND },
      opponent: { gy: [CELTIC] },
      expect: ({ after }) => has(after.opp.banished, CELTIC),
    },
    ...[
      [
        "search",
        `Duel.SendtoHand(Duel.GetDecktopGroup(0,1),nil,REASON_EFFECT)`,
      ],
      ["draw", `Duel.Draw(0,1,REASON_EFFECT)`],
      [
        "gy_summon",
        `Duel.SpecialSummon(${at(0, "LOCATION_GRAVE", CELTIC)},0,0,0,false,false,POS_FACEUP)`,
      ],
      [
        "banish",
        `Duel.Remove(${at(0, "LOCATION_GRAVE", CELTIC)},POS_FACEUP,REASON_EFFECT)`,
      ],
    ].flatMap(([what, event]) => [
      {
        name: `player_cannot ${what}`,
        ...act({ k: "player_cannot", who: "you", what }),
        you: { hand: HAND, gy: [CELTIC] },
        moves: ["activate", LEVER],
        event,
        expect: nothingHappened,
      },
      {
        name: `players_cannot ${what}`,
        slot: "s_cont",
        effect: {
          kind: "continuous",
          acts: [{ k: "players_cannot", who: "you", what }],
        },
        you: { spells: [TEST_CARD], gy: [CELTIC] },
        lua: `Duel.ChangePosition(${onField(0, "SZONE", TEST_CARD)},POS_FACEUP)`,
        event,
        expect: nothingHappened,
      },
    ]),
    {
      name: "each_time",
      ...act({ k: "each_time", event: "damage", acts: [DRAW] }),
      you: { hand: HAND },
      moves: ["activate", LEVER],
      event: "Duel.Damage(0,500,REASON_EFFECT)",
      expect: ({ before, after }) =>
        after.you.lp === START - 500 &&
        after.you.deck.length === before.you.deck.length - 1,
    },
    {
      name: "each_time, an opponent's Special Summon",
      ...act({ k: "each_time", acts: [GAIN] }),
      you: { hand: HAND },
      opponent: { gy: [CELTIC] },
      moves: ["activate", LEVER],
      event: `Duel.SpecialSummon(${at(1, "LOCATION_GRAVE", CELTIC)},0,1,1,false,false,POS_FACEUP)`,
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    {
      name: "discard_to_draw",
      ...act({ k: "discard_to_draw", n: 1, extra: 1 }),
      you: { hand: [TEST_CARD, CELTIC] },
      expect: ({ before, after }) =>
        after.you.gy.length === 2 &&
        after.you.deck.length === before.you.deck.length - 2,
    },
    {
      name: "draw_to_match",
      ...act({ k: "draw_to_match" }),
      you: { hand: HAND },
      opponent: { hand: [CELTIC, CELTIC] },
      expect: ({ after }) =>
        after.you.hand.length === Math.min(3, after.opp.hand.length),
    },
    {
      name: "reveal_and_pick",
      ...act({ k: "reveal_and_pick", n: 2, kind: "monster", rest: "grave" }),
      you: { hand: HAND, deck: [CELTIC, KURIBOH] },
      expect: ({ before, after }) =>
        after.you.gy.length === 2 &&
        after.you.deck.length === before.you.deck.length - 2,
    },
    {
      name: "switch_all_stats",
      ...act({ k: "switch_all_stats" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => find(after.opp.monsters, CELTIC).attack === 1200,
    },
    {
      name: "multiply_stats",
      ...act({ k: "multiply_stats" }),
      you: { hand: HAND },
      opponent: { monsters: [CELTIC] },
      expect: ({ after }) => find(after.opp.monsters, CELTIC).attack === 700,
    },
    {
      name: "all_become_attribute",
      effect: {
        acts: [
          { k: "all_become_attribute", new_attr: "FIRE" },
          {
            k: "do_if",
            conds: [{ k: "all_yours_are", attr: "FIRE" }],
            acts: [GAIN],
          },
        ],
      },
      you: { hand: HAND, monsters: [CELTIC] },
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    {
      name: "all_become_type",
      effect: {
        acts: [
          { k: "all_become_type", new_race: "Fairy" },
          {
            k: "do_if",
            conds: [{ k: "all_yours_are", race: "Fairy" }],
            acts: [GAIN],
          },
        ],
      },
      you: { hand: HAND, monsters: [CELTIC] },
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    ...["grave", "banish", "from_gy"].map((how) => ({
      name: `apply_spell_from ${how}`,
      ...act({ k: "apply_spell_from", zone: "hand", how }),
      you:
        how === "from_gy"
          ? { hand: HAND, gy: [POT] }
          : { hand: [TEST_CARD, POT] },
      expect: ({ before, after }) =>
        has(after.you[how === "grave" ? "gy" : "banished"], POT) &&
        after.you.deck.length === before.you.deck.length - 2,
    })),
    {
      name: "protect_all",
      ...act({ k: "protect_all" }),
      you: { hand: HAND, monsters: [CELTIC] },
      moves: ["activate", LEVER],
      event: `Duel.Destroy(${onField(0, "MZONE", CELTIC)},REASON_EFFECT)`,
      expect: ({ after }) => has(after.you.monsters, CELTIC),
    },
    {
      name: "move_up_to_count",
      ...act({ k: "move_up_to_count" }),
      you: { hand: HAND, monsters: [CELTIC, CELTIC] },
      opponent: { monsters: [CELTIC, KURIBOH, BLUE_EYES] },
      expect: ({ after }) =>
        after.opp.gy.length >= 1 && after.opp.gy.length <= 2,
    },
    {
      name: "hand_stays_revealed",
      ...act({ k: "hand_stays_revealed" }),
      you: { hand: HAND },
      opponent: { hand: [CELTIC] },
      moves: ["activate", LEVER],
      event:
        "if Duel.GetMatchingGroup(Card.IsPublic,0,0,LOCATION_HAND,nil):GetCount()>0 then Duel.Recover(0,1000,REASON_EFFECT) end",
      expect: ({ after }) => after.you.lp === START + 1000,
    },
    ...[
      ["half", 500],
      ["none", 0],
      ["double", 2000],
    ].map(([change, lost]) => ({
      name: `damage_changes ${change}`,
      ...act({ k: "damage_changes", change }),
      you: { hand: HAND },
      moves: ["activate", LEVER],
      event: "Duel.Damage(0,1000,REASON_EFFECT)",
      expect: ({ after }) => after.you.lp === START - lost,
    })),
    // ---- always on
    {
      name: "first_destruction_saved",
      ...lasting({ k: "first_destruction_saved" }),
      you: { monsters: [TEST_CARD, CELTIC] },
      moves: [LEVER],
      event: `local c=${onField(0, "MZONE", CELTIC)} Duel.Destroy(c,REASON_EFFECT) Duel.Destroy(${onField(0, "MZONE", TEST_CARD)},REASON_EFFECT) if c:IsOnField() then Duel.Recover(0,1000,REASON_EFFECT) end Duel.Destroy(c,REASON_EFFECT)`,
      expect: ({ after }) =>
        after.you.lp === START + 1000 &&
        has(after.you.gy, CELTIC) &&
        has(after.you.monsters, TEST_CARD),
    },
    ...[
      [
        "also_attribute",
        { new_attr: "FIRE" },
        "c:IsAttribute(ATTRIBUTE_FIRE) and c:IsAttribute(ATTRIBUTE_EARTH)",
      ],
      [
        "also_type",
        { new_race: "Fairy" },
        "c:IsRace(RACE_FAIRY) and c:IsRace(RACE_WARRIOR)",
      ],
    ].map(([k, more, test]) => ({
      name: k,
      ...lasting({ k, ...more }),
      you: { monsters: [TEST_CARD, CELTIC] },
      moves: [LEVER],
      event: `local c=${onField(0, "MZONE", CELTIC)} if ${test} then Duel.Recover(0,1000,REASON_EFFECT) end`,
      expect: ({ after }) => after.you.lp === START + 1000,
    })),
    ...[1, 2].map((n) => ({
      name: `from_hand_if ${n === 1 ? "holds" : "does not hold"}`,
      slot: "t_normal",
      effects: [
        { acts: [GAIN] },
        {
          kind: "continuous",
          acts: [
            {
              k: "from_hand_if",
              conds: [{ k: "count_cards", how: "least", n, zone: "mzone" }],
            },
          ],
        },
      ],
      you: { hand: HAND, monsters: [CELTIC] },
      expect: (r) => r.offered === (n === 1),
    })),
    {
      name: "from_hand_if without conditions",
      slot: "t_normal",
      effects: [
        { acts: [GAIN] },
        { kind: "continuous", acts: [{ k: "from_hand_if" }] },
      ],
      you: { hand: HAND },
      expect: (r) => r.offered,
    },
    {
      name: "yours_not_negated",
      ...lasting({ k: "yours_not_negated", kind: "spell" }),
      you: { monsters: [TEST_CARD], hand: [POT] },
      lua: negatesEverything,
      moves: [POT],
      expect: ({ before, after }) =>
        after.you.deck.length === before.you.deck.length - 2,
    },
    {
      name: "no_response_to_yours",
      ...lasting({ k: "no_response_to_yours", kind: "spell" }),
      you: { monsters: [TEST_CARD], hand: [POT] },
      opponent: { spells: [TYPHOON] },
      moves: [POT],
      expect: ({ prompts }) =>
        !prompts.some(
          (p) =>
            p.type === M.SELECT_CHAIN && p.player === 1 && p.selects.length,
        ),
    },
    {
      name: "stats_per_different",
      ...lasting({ k: "stats_per_different", zone: "gy" }),
      you: { monsters: [TEST_CARD], gy: [CELTIC, KURIBOH, DARK_MAGICIAN] },
      expect: ({ after }) =>
        find(after.you.monsters, TEST_CARD).attack === 1600,
    },
    ...[true, false].map((enough) => ({
      name: `summon_self_if ${enough ? "can" : "cannot"}`,
      slot: "m_main",
      effect: {
        kind: "continuous",
        acts: [
          {
            k: "summon_self_if",
            once: true,
            conds: [{ k: "count_cards", how: "exact", n: 0, zone: "mzone" }],
            costs: [{ k: "banish_cards", n: 1 }],
          },
        ],
      },
      you: { hand: HAND, gy: enough ? [CELTIC] : [] },
      moves: [specialSummonTest],
      expect: ({ after }) =>
        has(after.you.monsters, TEST_CARD) === enough &&
        has(after.you.banished, CELTIC) === enough,
    })),
    {
      name: "summon_self_if without conditions",
      slot: "m_main",
      effect: { kind: "continuous", acts: [{ k: "summon_self_if" }] },
      you: { hand: HAND },
      moves: [specialSummonTest],
      expect: ({ after }) => has(after.you.monsters, TEST_CARD),
    },
    // ---- limits
    {
      name: "one_effect_per_turn",
      slot: "m_main",
      effects: [1000, 2000].map((n) => ({
        acts: [{ k: "recover", n }],
        limits: [{ k: "one_effect_per_turn" }],
      })),
      you: { monsters: [TEST_CARD] },
      moves: ["activate", "activate"],
      expect: (r) => !r.offered && r.after.you.lp <= START + 2000,
    },
    ...["spell", "trap"].map((what) => ({
      name: `no_response_by ${what}`,
      effect: { acts: [GAIN], limits: [{ k: "no_response_by", reply: what }] },
      you: { hand: HAND },
      opponent: { spells: [TYPHOON] },
      lua: `local c=${onField(1, "SZONE", TYPHOON)} c:SetStatus(STATUS_SET_TURN,false)`,
      expect: ({ prompts }) =>
        prompts.some(
          (p) =>
            p.type === M.SELECT_CHAIN &&
            p.player === 1 &&
            p.selects.some((c) => c.code === TYPHOON),
        ) ===
        (what === "trap"),
    })),
    // ---- Unions
    union(
      "union_stats",
      { k: "union_stats", amount: 800, stat: "both" },
      {
        expect: ({ after }) => {
          const celtic = find(after.you.monsters, CELTIC);
          return celtic.attack === 2200 && celtic.defense === 2000;
        },
      },
    ),
    unionHas("twice", "c:GetEffectCount(EFFECT_EXTRA_ATTACK)>0"),
    unionHas("all", "c:IsHasEffect(EFFECT_ATTACK_ALL)"),
    unionHas("direct", "c:IsHasEffect(EFFECT_DIRECT_ATTACK)"),
    unionHas("pierce", "c:IsHasEffect(EFFECT_PIERCE)"),
    unionHas("double", "c:IsHasEffect(EFFECT_CHANGE_BATTLE_DAMAGE)"),
    unionHas("banish", "c:IsHasEffect(EFFECT_BATTLE_DESTROY_REDIRECT)"),
    unionHas("battle", "c:IsHasEffect(EFFECT_INDESTRUCTABLE_BATTLE)"),
    unionHas("effect", "Duel.Destroy(c,REASON_EFFECT)==0"),
    unionHas("target", "c:IsHasEffect(EFFECT_CANNOT_BE_EFFECT_TARGET)"),
    ...["spells", "traps", "monsters"].map((ability) =>
      unionHas(ability, "c:IsHasEffect(EFFECT_IMMUNE_EFFECT)"),
    ),
    union(
      "union_when, battle damage",
      { k: "union_when", when: "damage", acts: [GAIN], must: true },
      {
        moves: [toBattle],
        answer: attackWith(CELTIC),
        until: (e) => e.lp[0] > START || e.turn > 3,
        expect: ({ after }) =>
          after.you.lp === START + 1000 && after.opp.lp === START - 1400,
      },
    ),
    union(
      "union_when, destroys by battle",
      { k: "union_when", acts: [GAIN], must: true },
      {
        opponent: { monsters: [KURIBOH] },
        moves: [toBattle],
        answer: attackWith(CELTIC),
        until: (e) => e.lp[0] > START || e.turn > 3,
        expect: ({ after }) => after.you.lp === START + 1000,
      },
    ),
    union(
      "union_when, in the Main Phase",
      { k: "union_when", when: "main", acts: [GAIN] },
      {
        passive: false,
        moves: ["activate"],
        expect: ({ after }) => after.you.lp === START + 1000,
      },
    ),
    {
      name: "equip_union_from",
      ...act({ k: "equip_union_from", zone: "hand" }),
      you: { hand: [TEST_CARD, Y_DRAGON], monsters: [X_HEAD] },
      expect: ({ after }) => has(after.you.spells, Y_DRAGON),
    },
    {
      name: "summon_equipped",
      ...act({ k: "summon_equipped" }),
      you: { hand: HAND, monsters: [KURIBOH, CELTIC] },
      lua: equipToCeltic(KURIBOH),
      expect: ({ after }) => has(after.you.monsters, KURIBOH),
    },
  ];
};
