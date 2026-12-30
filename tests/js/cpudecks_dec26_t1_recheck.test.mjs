// T1 recheck Dec 26 (Rare Fish, People Running About, Nightmare Horse, Neku, Roboyarou & Robolady) and the round-2 rules of
// the Dec 25 cpu-decks forum review that came without tests (w3 Dice Re-Roll, w5 Time Seal and Mucus Yolk, w6 Paralyzing
// Potion and King of the Swamp). Hand-built boards ask the CPU policy directly; both seats, a negative and a control case.
//   runtime/ai/node.exe node_modules/vitest/vitest.mjs run tests/js/cpudecks_dec26_t1_recheck.test.mjs
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MobileDuel, M, L } from "../../android/web/src/engine/duel.js";
import { smartContext } from "../../android/web/src/ai/smart_policy.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (p) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json"),
  data = json("android/web/public/engine-data.json");
const allCards = [...meta.cards, ...(meta.tokenCards || [])];
const id = (n) => {
  const c = allCards.find((c) => c.name === n);
  if (!c) throw Error("no card " + n);
  return c.id;
};
const DEF_UP = 4,
  DOWN = 8,
  UP = 5;

function board(
  seat,
  {
    turn = 5,
    phase = 4,
    lp = [8000, 8000],
    player = seat,
    relics = [[], []],
    stats = [[], []],
    decks = [12, 12],
  } = {},
) {
  const e = new MobileDuel(allCards);
  Object.assign(e, {
    data,
    lp: [...lp],
    turn,
    player,
    phase,
    events: [],
    visuals: [],
    peak: { turns: 0 },
    pendingSummons: [],
    activeChain: [],
    battleProtected: [false, false],
    tributeSets: new Set(),
    releasedForSet: [0, 0],
    cancelledAttacks: new Map(),
    piercingTurn: {},
    piercingCards: new Map(),
    feedbackStats: new Map(),
    misprintedHands: [new Set(), new Set()],
    misprintedHandStats: [new Map(), new Map()],
    attackLocks: new Map(),
    attacksThisTurn: new Map(),
    aiModifiers: { activeRelics: relics, statRelics: stats, firstPlayer: 0 },
  });
  const zones = [{}, {}];
  e.query = (s, l) => {
    const z = zones[s][l] || [];
    return l === L.MZONE || l === L.SZONE
      ? Array.from(
          { length: l === L.MZONE ? 5 : 6 },
          (_, i) => z.find((c) => c.sequence === i) || null,
        )
      : z;
  };
  const put = (
    name,
    side,
    loc,
    {
      position = loc === L.MZONE ? 1 : loc === L.SZONE ? 10 : 0,
      sequence,
      ...more
    } = {},
  ) => {
    const list = zones[side][loc] || (zones[side][loc] = []);
    const code = id(name),
      d = data[code] || {};
    const c = {
      code,
      controller: side,
      owner: side,
      location: loc,
      sequence: sequence ?? list.length,
      position,
      attack: d.attack,
      defense: d.defense,
      level: d.level,
      attribute: d.attribute,
      race: d.race,
      status: 0,
      ...more,
    };
    list.push(c);
    return c;
  };
  for (const s of [0, 1])
    for (let i = 0; i < decks[s]; i++) put("Kuriboh", s, L.DECK);
  return {
    e,
    put,
    me: seat,
    foe: 1 - seat,
    ctx: (prompt) => smartContext(e, seat, L, prompt),
  };
}
const idle = (seat, more = {}) => ({
  type: M.SELECT_IDLECMD,
  player: seat,
  summons: [],
  monster_sets: [],
  activates: [],
  spell_sets: [],
  special_summons: [],
  pos_changes: [],
  to_bp: true,
  to_ep: true,
  ...more,
});
const chainP = (seat, cards) => ({
  type: M.SELECT_CHAIN,
  player: seat,
  selects: cards,
});
const PHASE_MAIN2 = 0x100,
  PHASE_END = 0x200;
const at = (c) => ({
  controller: c.controller,
  location: c.location,
  sequence: c.sequence,
});

for (const seat of [0, 1]) {
  describe(`T1 recheck Dec 26 (seat ${seat})`, () => {
    it("Forgotten Temple of the Deep goes face-up in our Main Phase with a small Fish to protect", () => {
      const make = ({ fish = true, field = false, theirTurn = false } = {}) => {
        const b = board(seat, { player: theirTurn ? 1 - seat : seat }),
          { put, me } = b;
        put(fish ? "Crazy Fish" : "Kuriboh", me, L.HAND);
        if (field) put("Umi", me, L.SZONE, { sequence: 5, position: UP });
        const temple = put("Forgotten Temple of the Deep", me, L.HAND);
        return b
          .ctx(idle(me, { activates: [temple] }))
          .activation(temple, false);
      };
      expect(make()).toBe(60);
      expect(make({ fish: false })).toBeLessThan(0); // control: nothing to banish
      expect(make({ field: true })).toBeLessThan(0); // our Field Zone holds a face-up Field Spell
      expect(make({ theirTurn: true })).toBeLessThan(0);
    });

    it("a face-up Forgotten Temple of the Deep banishes only a Fish under attack, not in our own Main Phase", () => {
      const make = (attacked) => {
        const b = board(seat, { player: attacked ? 1 - seat : seat }),
          { put, me, foe, e } = b;
        const fish = put("Crazy Fish", me, L.MZONE, { sequence: 0 });
        const temple = put("Forgotten Temple of the Deep", me, L.SZONE, {
          sequence: 5,
          position: UP,
        });
        if (attacked) {
          e.attackCard = put("Celtic Guardian", foe, L.MZONE, { sequence: 0 });
          e.attackTarget = at(fish);
        }
        // An idle-command card carries no position.
        const offered = { ...temple, position: undefined };
        return b
          .ctx(
            attacked
              ? chainP(me, [offered])
              : idle(me, { activates: [offered] }),
          )
          .activation(offered, attacked);
      };
      expect(make(false)).toBeLessThan(0);
      expect(make(true)).toBe(100); // control: their attack on the Fish
    });

    it("Tailor of the Fickle takes their Equip only when one of our monsters can hold it", () => {
      const make = (ours) => {
        const b = board(seat),
          { put, me, foe } = b;
        const mine = put(ours, me, L.MZONE, { sequence: 0 });
        const lover = put("Happy Lover", foe, L.MZONE, { sequence: 0 });
        const theirFairy = put("Hysteric Fairy", foe, L.MZONE, {
          sequence: 1,
        });
        put("Silver Bow and Arrow", foe, L.SZONE, {
          sequence: 0,
          position: UP,
          equipCard: at(lover),
        });
        const tailor = put("Tailor of the Fickle", me, L.HAND);
        const ctx = b.ctx(idle(me, { activates: [tailor] }));
        return {
          use: ctx.activation(tailor, false),
          mine: ctx.targetScore("Tailor of the Fickle", mine, {}),
          theirs: ctx.targetScore("Tailor of the Fickle", theirFairy, {}),
        };
      };
      const fairy = make("Dancing Fairy");
      expect(fairy.use).toBe(80); // control: our Fairy can take Silver Bow and Arrow
      expect(fairy.mine).toBeGreaterThan(fairy.theirs);
      const fiend = make("Kuriboh");
      expect(fiend.use).toBeLessThan(0); // Fairy only: it would land on their Hysteric Fairy
      expect(fiend.mine).toBeLessThan(0);
    });

    it("Paralyzing Potion goes on their stronger non-Machine in our Main Phase 2 only", () => {
      const make = ({
        phase = PHASE_MAIN2,
        foeName = "Celtic Guardian",
      } = {}) => {
        const b = board(seat, { phase }),
          { put, me, foe } = b;
        const mine = put("King of the Swamp", me, L.MZONE, { sequence: 0 });
        const theirs = put(foeName, foe, L.MZONE, { sequence: 0 });
        const potion = put("Paralyzing Potion", me, L.HAND);
        const ctx = b.ctx(idle(me, { activates: [potion] }));
        return {
          use: ctx.activation(potion, false),
          mine: ctx.targetScore("Paralyzing Potion", mine, {}),
          theirs: ctx.targetScore("Paralyzing Potion", theirs, {}),
        };
      };
      const ok = make();
      expect(ok.use).toBe(80);
      expect(ok.theirs).toBeGreaterThan(ok.mine);
      expect(ok.mine).toBeLessThan(0); // never our own monster
      expect(make({ phase: 4 }).use).toBeLessThan(0); // Main Phase 1
      expect(make({ foeName: "Mechanicalchaser" }).use).toBeLessThan(0); // a Machine cannot take it
    });

    it("King of the Swamp keeps its search while Fusion Sage can fetch Polymerization", () => {
      const make = (sage) => {
        const b = board(seat),
          { put, me } = b;
        put("Polymerization", me, L.DECK);
        if (sage) put("Fusion Sage", me, L.HAND);
        const king = put("King of the Swamp", me, L.HAND);
        return b.ctx(idle(me, { activates: [king] })).activation(king, false);
      };
      expect(make(false)).toBeGreaterThan(0); // control
      expect(make(true)).toBeLessThan(0);
    });

    // TricMagic, Discord 2026-12-30: it is a Fusion Material Substitute, so its own discard must not count as one.
    it("King of the Swamp stays in the hand while it is the missing Fusion Material", () => {
      const make = ({ more = [], deck = ["Polymerization"] } = {}) => {
        const b = board(seat),
          { put, me } = b;
        put("Gaia the Dragon Champion", me, L.EXTRA);
        for (const name of ["Gaia The Fierce Knight", ...more])
          put(name, me, L.HAND);
        for (const name of deck) put(name, me, L.DECK);
        const king = put("King of the Swamp", me, L.HAND);
        return b.ctx(idle(me, { activates: [king] })).activation(king, false);
      };
      const POLYMERIZATION = "Polymerization",
        DRAGON = "Curse of Dragon";
      expect(make()).toBeLessThan(0);
      expect(make({ more: [DRAGON] })).toBe(104); // the Fusion is ready without it
      expect(make({ more: ["King of the Swamp"] })).toBe(104); // the second copy stands in
      expect(make({ deck: [POLYMERIZATION, DRAGON, DRAGON] })).toBe(70); // the other Material is easier to draw
    });

    it("Skull Invitation goes up beside our face-up Dark Room of Nightmare without an LP lead", () => {
      const make = ({ room = true, lp = 8000 } = {}) => {
        const b = board(seat, {
            player: 1 - seat,
            lp: seat ? [8000, lp] : [lp, 8000],
          }),
          { put, me } = b;
        if (room)
          put("Dark Room of Nightmare", me, L.SZONE, {
            sequence: 1,
            position: UP,
          });
        const skull = put("Skull Invitation", me, L.SZONE, { sequence: 0 });
        return b.ctx(chainP(me, [skull])).activation(skull, true);
      };
      expect(make()).toBe(70);
      expect(make({ room: false })).toBeLessThan(0); // control: no lead, no Dark Room
      expect(make({ lp: 1200 })).toBeLessThan(0); // our own 300s could finish us
    });

    it("Time Seal: one per turn", () => {
      const make = (used) => {
        const b = board(seat, { player: 1 - seat, phase: PHASE_END }),
          { put, me, e } = b;
        const seal = put("Time Seal", me, L.SZONE, { sequence: 0 });
        e.activationCounts = new Map(
          used ? [[`${e.turn}:${me}:${seal.code}`, 1]] : [],
        );
        return b.ctx(chainP(me, [seal])).activation(seal, true);
      };
      expect(make(false)).toBe(70);
      expect(make(true)).toBeLessThan(0);
    });

    it("Dice Re-Roll redoes a roll that went against us, not one that helped", () => {
      const b = board(seat),
        { me, foe, e } = b;
      const ctx = b.ctx(null);
      const toss = (card, rolls) => ({ code: id(card), turn: e.turn, rolls });
      const roll = (player, result) => ({ player, results: [result] });
      expect(ctx.diceRedo(toss("Graceful Dice", [roll(me, 2)]))).toBe(true);
      expect(ctx.diceRedo(toss("Graceful Dice", [roll(me, 5)]))).toBe(false);
      expect(ctx.diceRedo(toss("Graceful Dice", [roll(foe, 5)]))).toBe(true);
      expect(ctx.diceRedo(toss("Dice Jar", [roll(me, 2), roll(foe, 5)]))).toBe(
        true,
      );
      expect(ctx.diceRedo(toss("Dice Jar", [roll(me, 6), roll(foe, 1)]))).toBe(
        false,
      );
      expect(ctx.diceRedo(toss("Kuriboh", [roll(me, 1)]))).toBe(null); // control: no rule
    });

    it("Mucus Yolk waits in hand for a Umi it can still draw", () => {
      const make = ({
        umiInDeck = true,
        umiUp = false,
        equip = false,
      } = {}) => {
        const b = board(seat),
          { put, me, e } = b;
        if (umiInDeck) put("Umi", me, L.DECK);
        if (umiUp) put("Umi", me, L.SZONE, { sequence: 5, position: UP });
        if (equip) put("Legendary Sword", me, L.HAND);
        put("Mucus Yolk", me, L.HAND);
        return e.mucusYolkWaits(me);
      };
      expect(make()).toBe(true);
      expect(make({ umiUp: true })).toBe(false); // it has 200 ATK now
      expect(make({ equip: true })).toBe(false); // an Equip Spell gives it ATK
      expect(make({ umiInDeck: false })).toBe(false); // control: nothing to wait for
    });
  });
}
