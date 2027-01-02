// Draft Onslaught with four players: the turn orders, what changes when one goes out, scoring, and whole duels on the
// engine. The rules shared with three players are in the other onslaught tests.
import { describe, expect, it } from "vitest";
import {
  canReverse,
  countdownTarget,
  createGame,
  eliminate,
  endTurn,
  nextFight,
  reverseOrder,
} from "../../android/web/src/onslaught/onslaught-turns.js";
import {
  createMatch,
  gamePoints,
  recordGame,
} from "../../android/web/src/onslaught/onslaught-scoring.js";
import { gameCoins } from "../../android/web/src/onslaught/onslaught-coins.js";
import { BENCHES } from "../../android/web/src/onslaught/onslaught-duel.js";
import {
  OcgLocation as L,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import {
  CARDS,
  count,
  duelWith,
  engine,
  find,
  passUntil,
} from "./onslaught-script.mjs";
import { randomDifference, removalDifference } from "./onslaught-lockstep.mjs";

const [A, B, C, D] = [0, 1, 2, 3];
const SEATS = [A, B, C, D];
const FULL_LP = SEATS.map(() => 8000);
const ORDERS = ["pairs", "circle"];
const ROUND = 12;

const start = (order) => createGame({ players: SEATS.length, order });
const advance = (game, turns) =>
  Array.from({ length: turns }).reduce((g) => endTurn(g, FULL_LP), game);
const played = (game, turns) =>
  Array.from({ length: turns }, (_, i) => advance(game, i).fight);

describe("turn orders of four", () => {
  it("has everyone attack every other player once a round in Pairs", () => {
    const fights = played(start("pairs"), ROUND).map(String);
    expect(new Set(fights).size).toBe(ROUND);
  });

  it("goes around in Circle", () => {
    expect(played(start("circle"), 5)).toEqual([
      [A, B],
      [B, C],
      [C, D],
      [D, A],
      [A, B],
    ]);
  });

  it.each(ORDERS)("%s gives everyone a turn before anyone attacks", (order) => {
    const game = start(order);
    const actors = played(game, SEATS.length).map(([actor]) => actor);
    expect(actors.toSorted()).toEqual(SEATS);
    expect(game.attackBanTurns).toBe(3);
  });

  it.each(ORDERS)("%s: reversing twice changes nothing", (order) => {
    const game = advance(start(order), 4);
    const reversed = reverseOrder(game);
    expect(nextFight(reversed)).not.toEqual(nextFight(game));
    expect(nextFight(reverseOrder(reversed))).toEqual(nextFight(game));
  });

  it("turns Circle around", () => {
    const game = reverseOrder(advance(start("circle"), 4));
    const actors = played(game, 5).map(([actor]) => actor);
    expect(actors).toEqual([A, D, C, B, A]);
  });
});

describe("one of four goes out", () => {
  it.each(ORDERS)("%s: the other three keep taking turns", (order) => {
    for (const out of SEATS)
      for (let turn = 1; turn <= ROUND; turn++) {
        const game = eliminate(advance(start(order), turn - 1), [out]);
        const coming = played(endTurn(game, FULL_LP), 6);
        const own = SEATS.map((s) => coming.filter(([a]) => a === s).length);
        expect(own).toEqual(SEATS.map((seat) => (seat === out ? 0 : 2)));
        expect(coming.flat()).not.toContain(out);
      }
  });

  it("still allows reversals with three left, not with two", () => {
    const three = eliminate(advance(start("pairs"), 4), [C]);
    expect([canReverse(three), countdownTarget(three)]).toEqual([true, 30]);
    const two = eliminate(three, [D]);
    expect([canReverse(two), countdownTarget(two)]).toEqual([false, 20]);
  });
});

describe("points and coins of four", () => {
  const places = [[B], [D], [A], [C]];

  it("pay 4 to 1 points, 540 coins for 4th place", () => {
    expect(gamePoints({ places })).toEqual([2, 4, 1, 3]);
    expect(gameCoins({ places }).map(({ place }) => place)).toEqual([
      400, 160, 540, 280,
    ]);
  });

  it("play to 12 points", () => {
    let match = createMatch(SEATS.length);
    for (let game = 0; game < 2; game++) match = recordGame(match, { places });
    expect(match.winners).toEqual([]);
    expect(recordGame(match, { places }).winners).toEqual([B]);
  });
});

describe.skipIf(!engine)("duels of four", () => {
  const deck = () => ({ main: Array(30).fill(CARDS.mysticalElf), extra: [] });
  const fourWith = (setup, options = {}) =>
    duelWith(setup, { order: "circle", decks: SEATS.map(deck), ...options });

  it("keeps each player's board while two sit out", () => {
    const places = [0, 1, ...BENCHES];
    const monsters = [
      CARDS.geminiElf,
      CARDS.summonedSkull,
      CARDS.archfiendSoldier,
      CARDS.timeMachine,
    ];
    const duel = fourWith((d) =>
      places.forEach((side, seat) => {
        if (monsters[seat] !== CARDS.timeMachine)
          d.addCard(side, monsters[seat], L.MZONE, 0, P.FACEUP_ATTACK);
        else d.addCard(side, monsters[seat], L.SZONE, 0);
      }),
    );
    for (let turn = 1; turn <= 9; turn++) {
      passUntil(duel, turn);
      expect(duel.sides.toSorted()).toEqual(duel.game.fight.toSorted());
      for (const seat of SEATS) {
        const zone = seat === D ? L.SZONE : L.MZONE;
        expect(
          find(duel, seat, zone, monsters[seat]),
          `turn ${turn}`,
        ).toBeDefined();
      }
    }
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it("loads the relic script of a player on the second bench for them", () => {
    const bonus = `local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD) e:SetCode(EFFECT_UPDATE_ATTACK)
e:SetTargetRange(LOCATION_MZONE,0) e:SetValue(100) Duel.RegisterEffect(e,1)`;
    const duel = fourWith(
      (d) => {
        for (const side of [0, 1, ...BENCHES])
          d.addCard(side, CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK);
      },
      { relicScripts: ["", "", "", bonus] },
    );
    passUntil(duel, 3);
    const attack = (seat) => find(duel, seat, L.MZONE, CARDS.geminiElf).attack;
    expect(duel.game.fight).toEqual([C, D]);
    expect(attack(D) - attack(C)).toBe(100);
    duel.destroy();
  });

  it("clears the board of a player who leaves while sitting out", () => {
    const duel = fourWith((d) =>
      d.addCard(BENCHES[1], CARDS.geminiElf, L.MZONE, 0, P.FACEUP_ATTACK),
    );
    passUntil(duel, 1);
    duel.leave(D);
    passUntil(duel, 8);
    expect(duel.game.alive).toEqual([true, true, true, false]);
    expect(count(duel, A, L.HAND)).toBeGreaterThan(5);
    expect(duel.errors).toEqual([]);
    duel.destroy();
  });

  it.each(ORDERS)("%s: two copies never drift apart", (order) => {
    const problems = [];
    const moments = {};
    for (let seed = 1; seed <= 12; seed++) {
      problems.push(randomDifference(seed, order, true, SEATS.length));
      problems.push(removalDifference(seed, order, moments, SEATS.length));
    }
    expect(problems.filter(Boolean)).toEqual([]);
    expect(Object.keys(moments).length).toBeGreaterThan(3);
  });
});
