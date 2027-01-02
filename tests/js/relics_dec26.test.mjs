// The wish shadow relics picked on 2026-12-26 (game/relics/relics_dec26.py) in the real core, with the Lua passives.py
// writes, and the CPU's End Phase guard for Sacrifices Must Be Made (src/ai/upkeep-guard.js). Run rules (Deck Master's
// pick and coins, Puzzlebox copies, Disposable Cards): tests/python/test_relics_dec26.py.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MobileDuel,
  M,
  R,
  I,
  B,
  L,
} from "../../android/web/src/engine/duel.js";
import {
  keepSacrifice,
  SACRIFICE_RELIC,
} from "../../android/web/src/ai/upkeep-guard.js";
import {
  cpuAnswers,
  PUZZLEBOX,
} from "../../android/web/src/relics/puzzlebox.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (p) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((c) => c.name === name).id;
// A Normal Monster of each Level 1-5, for Straight Field.
const normalOfLevel = (level) =>
  meta.cards.find((c) => c.type === "Normal Monster" && c.level === level).id;
const START_LP = 8000;
const HAND = 5;
const TURN_ONE_DRAW = 1; // the first player draws on turn 1 in this game
const DECK = 40;
const KURIBOH = id("Kuriboh");
const BEWD = id("Blue-Eyes White Dragon");
const CALL = id("Call of the Haunted");
const SKULL_SERVANT = id("Skull Servant");
const SKULL_SERVANT_ATK = 300;
const STRAIGHT_WIN = 0x71;
const SACRIFICE_WIN = 0x72;
const LEVELS = [1, 2, 3, 4, 5].map(normalOfLevel);

// Each test's duel script, as passives.script writes it for a run that owns only that relic.
const RUNS = {
  none: {},
  deck_master: { artifacts: ["cursed_deck_master"], deck_master: BEWD },
  lich: { artifacts: ["cursed_lichs_mastery"] },
  straight: { artifacts: ["cursed_straight_field"] },
  sacrifices: { artifacts: [SACRIFICE_RELIC] },
  sacrificesSecond: { artifacts: [SACRIFICE_RELIC], first_player: 1 },
  bonz: { artifacts: ["cursed_bonz_voyage"] },
  bonzTwice: { artifacts: ["cursed_bonz_voyage", "cursed_bonz_voyage"] },
  reversed: { artifacts: ["cursed_reversed_duel"] },
  naughty: { artifacts: ["cursed_naughty_or_nice"], started_at: "test" },
};
const scripts = JSON.parse(
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        "base={'curses':[],'challenge_level':0,'character':0,'artifacts':[]}\n" +
        `print(json.dumps({k:passives.script(dict(base,**r),telemetry=False) for k,r in ${JSON.stringify(RUNS)}.items()}))`,
    ],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  ),
);
const duel = await new MobileDuel([
  ...meta.cards,
  ...(meta.tokenCards || []),
]).init([
  json("android/web/public/engine-data.json"),
  json("android/web/public/scripts.json"),
]);
const fill = (code) => Array.from({ length: DECK }, () => code);
const toField = (code, p, position = "POS_FACEUP_ATTACK") =>
  `Duel.MoveToField(Duel.CreateToken(${p},${code}),${p},${p},LOCATION_MZONE,${position},true)`;
// `setup` runs at the start of the first Draw Phase; `plan(m)` may answer player 0's prompts. Otherwise nobody attacks
// and each turn goes straight to its End Phase.
function play(key, { deck = fill(KURIBOH), setup = "", turns = 1, plan }) {
  const hook = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() ${setup} end) Duel.RegisterEffect(s,0)`;
  duel.start(
    deck,
    fill(KURIBOH),
    START_LP,
    START_LP,
    HAND,
    HAND,
    [],
    [],
    hook + "\n" + scripts[key],
  );
  for (
    let i = 0;
    i < 4000 && duel.pending && !duel.finished && duel.turn <= turns;
    i++
  ) {
    const m = duel.pending;
    const own = m.player === 0 && plan ? plan(m) : null;
    if (own) duel.respond(own);
    else if (m.type === M.SELECT_IDLECMD)
      duel.respond({
        type: R.SELECT_IDLECMD,
        action: m.to_ep ? I.TO_EP : I.TO_BP,
        index: null,
      });
    else if (m.type === M.SELECT_BATTLECMD)
      duel.respond({
        type: R.SELECT_BATTLECMD,
        action: m.to_m2 ? B.TO_M2 : B.TO_EP,
        index: null,
      });
    else if (m.type === M.SELECT_CHAIN)
      duel.respond({ type: R.SELECT_CHAIN, index: null });
    else duel.respond(duel.auto());
  }
  expect(duel.errors.filter((x) => String(x).trim())).toEqual([]);
}
const cards = (p, loc) => duel.query(p, loc).filter((c) => c && c.code);
const count = (code, p, loc = L.MZONE) =>
  cards(p, loc).filter((c) => c.code === code).length;
// Player 0 attacks with its first attacker on `turn`.
const attackOn = (turn) => (m) => {
  if (duel.turn !== turn) return null;
  if (m.type === M.SELECT_IDLECMD && m.to_bp)
    return { type: R.SELECT_IDLECMD, action: I.TO_BP, index: null };
  if (m.type === M.SELECT_BATTLECMD && m.attacks.length)
    return { type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 };
  return null;
};

describe("Dec 26 wish shadow relics in the core", () => {
  it("Deck Master: Special Summoned from the Deck during the 5th Standby Phase", () => {
    const deck = [BEWD, ...fill(KURIBOH).slice(1)];
    play("deck_master", { deck, turns: 7 });
    expect(count(BEWD, 0)).toBe(0);
    play("deck_master", { deck, turns: 9 });
    expect(count(BEWD, 0)).toBe(1);
  });

  it("Lich's Mastery: 1 LP instead of 0, the Deck banished but its bottom card", () => {
    play("lich", { setup: "Duel.Damage(0,9000,REASON_EFFECT)" });
    expect(duel.finished).toBeFalsy();
    // The setup runs before turn 1's draw, so the bottom card that stays is then drawn.
    expect(duel.lp[0]).toBe(1);
    expect(cards(0, L.REMOVED).length).toBe(DECK - HAND - 1);
    expect(cards(0, L.HAND).length).toBe(HAND + TURN_ONE_DRAW);
    // Once per Duel: a second 0 LP on turn 3 loses.
    const later =
      "local d=Effect.GlobalEffect() d:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) d:SetCode(EVENT_PHASE_START|PHASE_MAIN1) d:SetCondition(function() return Duel.GetTurnCount()==3 end) d:SetOperation(function() Duel.Damage(0,100,REASON_EFFECT) end) Duel.RegisterEffect(d,0)";
    play("lich", {
      setup: `Duel.Damage(0,9000,REASON_EFFECT) ${later}`,
      turns: 3,
    });
    expect(duel.finished?.player).toBe(1);
  });

  it("Lich's Mastery: the first Standby Phase banishes the top half of the Deck", () => {
    play("lich", {});
    const left = DECK - HAND - TURN_ONE_DRAW;
    expect(cards(0, L.DECK).length).toBe(left - Math.floor(left / 2));
    expect(cards(0, L.REMOVED).length).toBe(Math.floor(left / 2));
  });

  it("Straight Field: Level x 100 ATK, one monster per Level, and the straight wins", () => {
    let kuribohSummons = null;
    const watch = (m) => {
      if (m.type === M.SELECT_IDLECMD && kuribohSummons === null)
        kuribohSummons = m.summons.filter((c) => c.code === KURIBOH).length;
      return null;
    };
    play("straight", { setup: toField(KURIBOH, 0), plan: watch });
    expect(kuribohSummons).toBe(0);
    expect(cards(0, L.MZONE)[0].attack).toBe(300 + 100);
    const setup = LEVELS.map((code) => toField(code, 0)).join(" ");
    play("straight", { setup, turns: 1 });
    expect(duel.finished).toBeFalsy();
    play("straight", { setup, turns: 2 });
    expect(duel.finished?.player).toBe(0);
    expect(Number(duel.finished?.reason)).toBe(STRAIGHT_WIN);
    expect(duel.finished.cards.map(Number)).toEqual(LEVELS);
  });

  // Straight Field with `field` on the field and `hand` in the hand (the Deck is only `RITUAL_SPELL`): tries to Summon or
  // activate `use`, says if it could, and what is on the field and in the GY after it.
  const RITUAL_SPELL = id("Black Illusion Ritual");
  const straightWith = ({ field, hand, extra = [], use, tribute }) => {
    let offered = false;
    play("straight", {
      deck: fill(RITUAL_SPELL),
      setup: [
        ...field.map((code) => toField(code, 0)),
        ...hand.map(
          (code) =>
            `Duel.SendtoHand(Duel.CreateToken(0,${code}),0,REASON_RULE)`,
        ),
        ...extra.map(
          (code) =>
            `Duel.SendtoDeck(Duel.CreateToken(0,${code}),0,0,REASON_RULE)`,
        ),
      ].join(" "),
      plan: (m) => {
        if (m.type === M.SELECT_TRIBUTE && tribute)
          return {
            type: R.SELECT_TRIBUTE,
            indicies: [m.selects.findIndex((c) => c.code === tribute)],
          };
        if (m.type !== M.SELECT_IDLECMD || offered) return null;
        for (const [list, action] of [
          ["summons", I.SELECT_SUMMON],
          ["activates", I.SELECT_ACTIVATE],
        ]) {
          const index = m[list].findIndex((c) => c.code === use);
          if (index < 0) continue;
          offered = true;
          return { type: R.SELECT_IDLECMD, action, index };
        }
        return null;
      },
    });
    const codes = (loc) => cards(0, loc).map((c) => c.code);
    return { offered, field: codes(L.MZONE), grave: codes(L.GRAVE) };
  };
  const OLD = LEVELS[4];
  const NEW = meta.cards.find(
    (c) => c.type === "Normal Monster" && c.level === 5 && c.id !== OLD,
  ).id;

  it("Straight Field: a Tribute Summon may use up the monster of the same Level", () => {
    const only = straightWith({ field: [OLD], hand: [NEW], use: NEW });
    expect(only.field).toEqual([NEW]);
    expect(only.grave).toEqual([OLD]);
    // Another monster is Tributed instead: the old one can't stay beside the new one.
    const other = straightWith({
      field: [OLD, KURIBOH],
      hand: [NEW],
      use: NEW,
      tribute: KURIBOH,
    });
    expect(other.field).toEqual([NEW]);
    expect(other.grave.sort()).toEqual([OLD, KURIBOH].sort());
  });

  it("Straight Field: a Ritual Summon may use up the monster of the same Level", () => {
    const RELINQUISHED = id("Relinquished");
    const ritual = straightWith({
      field: [KURIBOH],
      hand: [RELINQUISHED],
      use: RITUAL_SPELL,
    });
    expect(ritual.field).toEqual([RELINQUISHED]);
    expect(ritual.grave).toContain(KURIBOH);
  });

  it("Straight Field: a Fusion Summon needs the monster of the same Level as a material", () => {
    const [GHOST, SERVANT, ROCK, POLY] = [
      "Flame Ghost",
      "Skull Servant",
      "Dissolverock",
      "Polymerization",
    ].map(id);
    const fuse = (field, hand) =>
      straightWith({
        field,
        hand: [...hand, POLY],
        extra: [GHOST],
        use: POLY,
      });
    const used = fuse([ROCK], [SERVANT]);
    expect(used.field).toEqual([GHOST]);
    expect(used.grave).toContain(ROCK);
    // A Level 3 monster that is no material of Flame Ghost keeps it out.
    expect(fuse([LEVELS[2]], [SERVANT, ROCK]).offered).toBe(false);
  });

  it("Straight Field: a Special Summon may Tribute the monster of the same Level as its cost", () => {
    const [MAGICIAN, KNIGHT, TITLE] = [
      "Dark Magician",
      "Dark Magician Knight",
      "Knight's Title",
    ].map(id);
    const title = (field) =>
      straightWith({ field, hand: [TITLE, KNIGHT], use: TITLE });
    const knight = title([MAGICIAN]);
    expect(knight.offered).toBe(true);
    // The Knight destroys a card when it is Summoned: here, itself.
    expect(knight.grave).toEqual(expect.arrayContaining([MAGICIAN, KNIGHT]));
    // Metamorphosis looks for the Fusion Monster inside its cost: only the Level 3 monster can pay for a Level 3 one.
    const [METAMORPHOSIS, FUSION] = ["Metamorphosis", "Flame Ghost"].map(id);
    const changed = straightWith({
      field: [LEVELS[2], KURIBOH],
      hand: [METAMORPHOSIS],
      extra: [FUSION],
      use: METAMORPHOSIS,
    });
    expect(changed.field.sort()).toEqual([FUSION, KURIBOH].sort());
    // Summoner Monk's cost is a discard, so it stays on the field and no Level 4 monster may join it.
    const MONK = id("Summoner Monk");
    const monk = straightWith({
      field: [MONK],
      hand: [],
      extra: [LEVELS[3], LEVELS[3], LEVELS[3]],
      use: MONK,
    });
    expect(monk.offered).toBe(false);
  });

  it("Sacrifices Must Be Made: an empty field at the End Phase loses", () => {
    play("sacrifices", {});
    expect(duel.finished?.player).toBe(1);
    expect(Number(duel.finished?.reason)).toBe(SACRIFICE_WIN);
    play("sacrifices", { setup: toField(KURIBOH, 0), turns: 2 });
    expect(count(KURIBOH, 0, L.GRAVE)).toBe(1);
    expect(duel.finished?.player).toBe(0);
  });

  it("Sacrifices Must Be Made: comes after every other End Phase effect (user, 2026-12-30)", () => {
    const destroyed = `${toField(KURIBOH, 0)} local d=Effect.GlobalEffect() d:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) d:SetCode(EVENT_PHASE|PHASE_END) d:SetCountLimit(1) d:SetOperation(function() Duel.Destroy(Duel.GetFieldGroup(0,LOCATION_ONFIELD,0),REASON_EFFECT) end) Duel.RegisterEffect(d,0)`;
    play("sacrifices", { setup: destroyed });
    // The effect took the only monster first, so nothing was left to send.
    expect(count(KURIBOH, 0, L.GRAVE)).toBe(1);
    expect(duel.finished?.player).toBe(1);
    expect(Number(duel.finished?.reason)).toBe(SACRIFICE_WIN);
  });

  describe("Sacrifices Must Be Made: effects of the card it sends (user, 2027-01-01)", () => {
    const LADYBUG = id("Skull-Mark Ladybug");
    const LADYBUG_LP = 1000;
    const HAND_LIMIT = 6;
    const MST = id("Mystical Space Typhoon");
    const setCard = (code, side) =>
      `Duel.MoveToField(Duel.CreateToken(${side},${code}),${side},${side},LOCATION_SZONE,POS_FACEDOWN,true)`;
    it.each([
      ["your card on your turn", 0, 1],
      ["the opponent's card on their turn", 1, 2],
    ])("trigger: %s", (_, side, turns) => {
      const both = `${toField(KURIBOH, 1 - side)} ${toField(LADYBUG, side)}`;
      play("sacrifices", { setup: both, turns });
      expect(count(LADYBUG, side, L.GRAVE)).toBe(1);
      expect(duel.lp[side]).toBe(START_LP + LADYBUG_LP);
    });
    it("comes after the hand size discard, and only once", () => {
      const drawn = `Duel.Draw(0,${HAND_LIMIT},REASON_RULE) ${toField(KURIBOH, 0)} ${toField(KURIBOH, 0)}`;
      let discardedWith = 0;
      play("sacrifices", {
        setup: drawn,
        plan: (m) => {
          if (m.type === M.SELECT_CARD && m.selects[0].location === L.HAND)
            discardedWith = cards(0, L.MZONE).length;
          return null;
        },
      });
      expect(discardedWith).toBe(2);
      expect(cards(0, L.HAND).length).toBe(HAND_LIMIT);
      expect(cards(0, L.MZONE).length).toBe(1);
    });
    it("waits until the other player passes their Set card, which isn't forced on them", () => {
      const windows = [];
      duel.respond = function (answer) {
        const m = this.pending;
        if (m.type === M.SELECT_CHAIN && m.lastStep !== undefined)
          windows.push([m.player, m.forced, ...m.selects.map((c) => c.code)]);
        return Object.getPrototypeOf(this).respond.call(this, answer);
      };
      try {
        play("sacrifices", {
          setup: `${toField(LADYBUG, 0)} ${setCard(MST, 0)} ${setCard(MST, 1)}`,
          plan: (m) =>
            m.type === M.SELECT_CARD
              ? {
                  type: R.SELECT_CARD,
                  indicies: [m.selects.findIndex((c) => c.code === LADYBUG)],
                }
              : null,
        });
      } finally {
        delete duel.respond;
      }
      expect(windows).toEqual([[1, false, MST]]);
      expect(duel.lp[0]).toBe(START_LP + LADYBUG_LP);
      expect(count(MST, 1, L.SZONE)).toBe(1);
    });
  });

  it("Sacrifices Must Be Made: the skipped turn 1 of a player who goes second costs nothing (Discord, Dec 30)", () => {
    play("sacrificesSecond", { turns: 1 });
    expect(duel.finished).toBeFalsy();
    // The opponent's own first End Phase still counts, and then the player's.
    play("sacrificesSecond", { turns: 2 });
    expect(duel.finished?.player).toBe(0);
    play("sacrificesSecond", { setup: toField(KURIBOH, 1), turns: 3 });
    expect(count(KURIBOH, 1, L.GRAVE)).toBe(1);
    expect(duel.finished?.player).toBe(1);
  });

  it("Sacrifices Must Be Made: the CPU Sets a card instead of ending with an empty field", () => {
    const stub = {
      aiModifiers: { activeRelics: [[], [SACRIFICE_RELIC]] },
      data: {},
      query: () => [],
    };
    const idle = {
      type: M.SELECT_IDLECMD,
      player: 1,
      monster_sets: [],
      spell_sets: [{ code: 1 }],
      summons: [{ code: 2 }],
      special_summons: [],
    };
    const end = { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
    expect(keepSacrifice(stub, idle, end)).toEqual({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_SPELL_SET,
      index: 0,
    });
    const battle = { type: M.SELECT_BATTLECMD, player: 1, to_m2: true };
    expect(
      keepSacrifice(stub, battle, {
        type: R.SELECT_BATTLECMD,
        action: B.TO_EP,
      }).action,
    ).toBe(B.TO_M2);
    const held = {
      ...stub,
      query: (side, loc) => (loc === L.SZONE ? [{ code: 3 }] : []),
    };
    // Relic stress sim 2026-12-26: going to a skipped Battle Phase ended the turn with an empty field.
    expect(keepSacrifice(stub, idle, { ...end, action: I.TO_BP }).action).toBe(
      I.SELECT_SPELL_SET,
    );
    expect(keepSacrifice(held, idle, end)).toBe(end);
    expect(keepSacrifice({ ...stub, aiModifiers: {} }, idle, end)).toBe(end);
  });

  // The two are tied like a monster "Call of the Haunted" Summoned itself, and a "Call of the Haunted" that leaves costs
  // its monster's original ATK (user, 2026-12-29).
  const destroyOn = (turn, code) =>
    `local d=Effect.GlobalEffect() d:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) d:SetCode(EVENT_PHASE_START|PHASE_MAIN1) d:SetCondition(function() return Duel.GetTurnCount()==${turn} end) d:SetOperation(function() local g=Duel.GetMatchingGroup(function(c) return c:IsCode(${code}) end,0,LOCATION_ONFIELD,0,nil) Duel.Destroy(g:GetFirst(),REASON_EFFECT) end) Duel.RegisterEffect(d,0)`;
  it('Bonz Voyage: each Standby Phase brings "Call of the Haunted" and its "Skull Servant"', () => {
    play("bonz", { turns: 3 });
    expect(count(CALL, 0, L.SZONE)).toBe(2);
    expect(count(SKULL_SERVANT, 0)).toBe(2);
    expect(duel.lp[0]).toBe(START_LP);
  });
  it.each([
    ["Skull Servant", SKULL_SERVANT],
    ["Call of the Haunted", CALL],
  ])("Bonz Voyage: destroying %s takes the other along", (_, code) => {
    play("bonz", { setup: destroyOn(1, code) });
    expect(count(CALL, 0, L.SZONE)).toBe(0);
    expect(count(SKULL_SERVANT, 0)).toBe(0);
    expect(count(CALL, 0, L.REMOVED)).toBe(1);
    expect(duel.lp[0]).toBe(START_LP - SKULL_SERVANT_ATK);
  });
  it("Bonz Voyage: a second copy does not double the damage", () => {
    play("bonzTwice", { setup: destroyOn(1, SKULL_SERVANT) });
    expect(count(SKULL_SERVANT, 0)).toBe(1);
    expect(duel.lp[0]).toBe(START_LP - SKULL_SERVANT_ATK);
  });
  it("Bonz Voyage: the player's own \"Call of the Haunted\" costs its monster's ATK too", () => {
    const own = `local call=Duel.CreateToken(0,${CALL}) Duel.MoveToField(call,0,0,LOCATION_SZONE,POS_FACEUP,true) local m=Duel.CreateToken(0,${BEWD}) Duel.MoveToField(m,0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) call:SetCardTarget(m)`;
    play("bonz", { setup: `${own} ${destroyOn(1, BEWD)}` });
    expect(duel.lp[0]).toBe(START_LP - 3000);
  });

  it("Reversed Duel: battle damage from a monster goes to the other player, direct damage does not", () => {
    play("reversed", {
      setup: `${toField(BEWD, 0)} ${toField(KURIBOH, 1)}`,
      turns: 3,
      plan: attackOn(3),
    });
    expect([duel.lp[0], duel.lp[1]]).toEqual([START_LP - 2700, START_LP]);
    play("reversed", { setup: toField(BEWD, 0), turns: 3, plan: attackOn(3) });
    expect([duel.lp[0], duel.lp[1]]).toEqual([START_LP, START_LP - 3000]);
  });

  it("Naughty or Nice: 2 more cards in hand, or 10 Stinkers in the Deck", () => {
    // Hand and GY together: the End Phase discards down to 6 cards.
    play("naughty", {});
    const kept = cards(0, L.HAND).length + cards(0, L.GRAVE).length,
      deck = cards(0, L.DECK).length,
      opening = HAND + TURN_ONE_DRAW;
    expect([
      [opening + 2, DECK - opening - 2],
      [opening, DECK - opening + 10],
    ]).toContainEqual([kept, deck]);
  });

  // Relic stress sim 2026-12-26: the CPU only took the player's prompts in the player's own turn, so the player still
  // answered chain prompts in the opponent's turn. The prompt's owner decides, whoever's turn it is.
  it("Millennium Puzzlebox: the CPU answers every prompt of the player's seat", () => {
    const run = { artifacts: [PUZZLEBOX] };
    const chainPrompt = { type: M.SELECT_CHAIN, player: 0 };
    expect(cpuAnswers(run, chainPrompt, {})).toBe(true);
    expect(cpuAnswers(run, { ...chainPrompt, player: 1 }, {})).toBe(false);
    expect(cpuAnswers({ artifacts: [] }, chainPrompt, {})).toBe(false);
    expect(cpuAnswers(run, chainPrompt, { tag: true })).toBe(false);
    expect(cpuAnswers(run, null, {})).toBe(false);
  });
});
