// Draft Onslaught turn order, elimination, reversal and turn limit (android/web/src/onslaught/onslaught-turns.js).
// The tables here are the ones in docs/online-ideas/draft-onslaught.md (online-ideas branch), written out as in the document.
import { describe, expect, it } from "vitest";
import {
  canAttack,
  canReverse,
  countdownTarget,
  createGame,
  eliminate,
  eliminationReward,
  endTurn,
  isOnBoard,
  nextFight,
  reverseOrder,
  settleLifePoints,
  turnOfBoardTurn,
  upcomingFights,
  winByCard,
} from "../../android/web/src/onslaught/onslaught-turns.js";

const SEATS = { A: 0, B: 1, C: 2 };
const NAMES = "ABC";
const fights = (...list) =>
  list.map((text) => [SEATS[text[0]], SEATS[text[1]]]);
const PAIRS = fights("AB", "BA", "CB", "AC", "CA", "BC");
const CIRCLE = fights("AB", "BC", "CA", "AB", "BC", "CA");
const FULL_LP = [8000, 8000, 8000];

// Plays whole turns with nothing happening.
function advance(game, turns, lifePoints = FULL_LP) {
  let next = game;
  for (let i = 0; i < turns; i++) next = endTurn(next, lifePoints);
  return next;
}

// The fights of the next `count` turns, played one by one.
function played(game, count) {
  const list = [];
  let next = game;
  for (let i = 0; i < count; i++) {
    list.push(next.fight);
    next = endTurn(next, FULL_LP);
  }
  return list;
}

describe("turn order tables", () => {
  it.each([
    ["pairs", PAIRS],
    ["circle", CIRCLE],
  ])("%s repeats its six turns", (order, table) => {
    expect(played(createGame({ order }), 12)).toEqual([...table, ...table]);
  });

  it("shows the current fight and the next one", () => {
    const game = createGame({ order: "pairs" });
    expect(game.fight).toEqual([0, 1]);
    expect(nextFight(game)).toEqual([1, 0]);
    expect(upcomingFights(game, 6)).toEqual(PAIRS);
  });

  it.each(["evenPairs", "pairs", "circle"])(
    "%s attacks everyone exactly once between their own turns",
    (order) => {
      const list = played(createGame({ order }), 30);
      for (let seat = 0; seat < 3; seat++) {
        const own = list.flatMap((fight, i) => (fight[0] === seat ? [i] : []));
        for (let i = 1; i < own.length; i++) {
          const between = list.slice(own[i - 1] + 1, own[i]);
          expect(between.filter((fight) => fight[1] === seat)).toHaveLength(1);
        }
      }
    },
  );
});

describe("the even Pairs order", () => {
  const ROUND = 18;
  const game = createGame({ order: "evenPairs" });
  const list = played(game, ROUND * 2);
  // From turn 3 on, the first that allows attacks.
  const round = list.slice(2, ROUND + 2);

  it("starts A, B, C and lets B attack on turn 5", () => {
    expect(list.slice(0, 6)).toEqual(
      fights("AB", "BA", "CB", "AC", "BA", "AB"),
    );
  });

  it("repeats after 18 turns, and nobody waits longer than in the old order", () => {
    expect(list.slice(ROUND)).toEqual(list.slice(0, ROUND));
    for (const seat of [0, 1, 2]) {
      const own = list.flatMap((fight, i) => (fight[0] === seat ? [i] : []));
      const gaps = own.slice(1).map((turn, i) => turn - own[i]);
      expect(Math.max(...gaps)).toBe(4);
      expect(Math.min(...gaps)).toBe(2);
    }
  });

  it("gives everyone the same attacks, also from players who just came back", () => {
    const attacks = {};
    const comebacks = [0, 0, 0];
    for (const [i, [attacker, target]] of round.entries()) {
      const pair = NAMES[attacker] + NAMES[target];
      attacks[pair] = (attacks[pair] || 0) + 1;
      if (!list[i + 1].includes(attacker)) comebacks[target]++;
    }
    expect(attacks).toEqual({ AB: 3, AC: 3, BA: 3, BC: 3, CA: 3, CB: 3 });
    expect(comebacks).toEqual([4, 4, 4]);
  });
});

describe("attack ban", () => {
  it("bars attacks on turns 1 and 2 by default", () => {
    let game = createGame({ order: "circle" });
    expect([canAttack(game), canAttack(advance(game, 1))]).toEqual([
      false,
      false,
    ]);
    expect(canAttack(advance(game, 2))).toBe(true);
    game = createGame({ order: "pairs", attackBanTurns: 1 });
    expect(canAttack(advance(game, 1))).toBe(true);
  });

  // The document: with two turns, through turn 6 everyone makes as many attacks as they take (Pairs).
  it.each([
    [2, true],
    [1, false],
  ])("with %i barred turns, Pairs attacks even out: %s", (ban, even) => {
    const open = played(createGame({ order: "pairs" }), 6).slice(ban);
    const count = (seat, side) =>
      open.filter((fight) => fight[side] === seat).length;
    expect([0, 1, 2].every((seat) => count(seat, 0) === count(seat, 1))).toBe(
      even,
    );
  });
});

describe("turn order reversal", () => {
  // Document example: a card is used on turn 4 (A v C) in Pairs.
  it("reproduces the reversal table", () => {
    const game = reverseOrder(advance(createGame({ order: "pairs" }), 3));
    expect(game.fight).toEqual([0, 2]);
    expect(nextFight(game)).toEqual([1, 0]);
    expect(played(game, 7)).toEqual(
      fights("AC", "BA", "CB", "AC", "CA", "BC", "AB"),
    );
  });

  it("swaps who attacks whom in Circle", () => {
    const game = reverseOrder(advance(createGame({ order: "circle" }), 3));
    expect(played(game, 4)).toEqual(fights("AB", "CB", "BA", "AC"));
  });

  // The document: the Trap (used by the player attacked) makes its user act next, or delays them if they were next.
  it.each(["evenPairs", "pairs", "circle"])(
    "%s: flips whether the defender is next",
    (order) => {
      let game = advance(createGame({ order }), 2);
      for (let i = 0; i < 6; i++) {
        const defender = game.fight[1];
        const wasNext = nextFight(game)[0] === defender;
        expect(nextFight(reverseOrder(game))[0] === defender).toBe(!wasNext);
        game = endTurn(game, FULL_LP);
      }
    },
  );

  it("cancels out when used twice in one turn", () => {
    const game = advance(createGame({ order: "pairs" }), 3);
    expect(nextFight(reverseOrder(reverseOrder(game)))).toEqual(
      nextFight(game),
    );
  });

  it("is usable from turn 3 and only with three players", () => {
    const start = createGame({ order: "pairs" });
    expect(canReverse(start)).toBe(false);
    expect(() => reverseOrder(start)).toThrow();
    expect(canReverse(advance(start, 2))).toBe(true);
    expect(canReverse(eliminate(advance(start, 2), [0]))).toBe(false);
  });
});

describe("elimination", () => {
  it("rewards the player facing the one who goes out, not one sitting out", () => {
    const game = createGame({ order: "pairs" });
    expect([0, 1, 2].map((seat) => eliminationReward(game, seat))).toEqual([
      1,
      0,
      null,
    ]);
  });

  it("rewards nobody when both players in the fight go out at once", () => {
    const game = createGame({ order: "pairs" });
    expect(eliminationReward(game, 0, [0, 1])).toBe(null);
    expect(eliminationReward(game, 0, [0, 2])).toBe(1);
  });

  // Turn 3 is C v B in Pairs: B defends, A sits out.
  it("gives the next turn to the survivor who did not just play", () => {
    const turnThree = advance(createGame({ order: "pairs" }), 2);
    const defenderOut = eliminate(turnThree, [1]);
    expect(nextFight(defenderOut)).toEqual([0, 2]);
    expect(played(defenderOut, 4).slice(1)).toEqual(fights("AC", "CA", "AC"));
    expect(nextFight(eliminate(turnThree, [0]))).toEqual([1, 2]);
  });

  // The turn player is out: the survivor whose own turn is longest ago goes next.
  it("handles the turn player going out", () => {
    const turnThree = advance(createGame({ order: "pairs" }), 2);
    expect(nextFight(eliminate(turnThree, [2]))).toEqual([0, 1]);
  });

  it("follows the order when neither survivor has had a turn", () => {
    const game = eliminate(createGame({ order: "pairs" }), [0]);
    expect(nextFight(game)).toEqual([1, 2]);
  });

  it("ends the game when one player is left", () => {
    let game = eliminate(createGame({ order: "pairs" }), [1]);
    game = eliminate(game, [0]);
    expect(game.result).toEqual({
      reason: "last-standing",
      places: [[2], [0], [1]],
    });
    expect(() => endTurn(game, FULL_LP)).toThrow();
  });

  it("ties players who go out at once", () => {
    const two = eliminate(createGame({ order: "pairs" }), [0, 1]);
    expect(two.result.places).toEqual([[2], [0, 1]]);
    const last = eliminate(
      eliminate(createGame({ order: "pairs" }), [0]),
      [1, 2],
    );
    expect(last.result.places).toEqual([[1, 2], [0]]);
  });
});

describe("instant wins", () => {
  it("wins against everyone, also against a player already out", () => {
    const game = winByCard(eliminate(createGame({ order: "pairs" }), [2]), 1);
    expect(game.result).toEqual({
      reason: "instant-win",
      places: [[1], [0, 2]],
    });
  });
});

describe("turn limit", () => {
  const atLimit = () => advance(createGame({ order: "pairs" }), 65);

  it("ranks the players still in by LP after turn 66", () => {
    const before = atLimit();
    expect([before.turn, before.result]).toEqual([66, null]);
    expect(endTurn(before, [100, 8000, 4000]).result).toEqual({
      reason: "turn-limit",
      places: [[1], [2], [0]],
    });
  });

  it("puts eliminated players below the survivors", () => {
    const game = endTurn(eliminate(atLimit(), [1]), [500, 0, 900]);
    expect(game.result.places).toEqual([[2], [0], [1]]);
  });

  it("plays sudden death while LP is tied", () => {
    let game = endTurn(atLimit(), [3000, 3000, 8000]);
    expect([game.turn, game.suddenDeath, game.result]).toEqual([
      67,
      true,
      null,
    ]);
    game = settleLifePoints(game, [3000, 3000, 7000]);
    expect(game.result).toBe(null);
    game = settleLifePoints(game, [3000, 2000, 7000]);
    expect(game.result.places).toEqual([[2], [0], [1]]);
  });

  it("takes any limit", () => {
    const game = advance(createGame({ order: "circle", turnLimit: 6 }), 5);
    expect(endTurn(game, [3, 2, 1]).result.reason).toBe("turn-limit");
  });
});

describe("cards that count turns", () => {
  it("counts only turns with their user on the board", () => {
    const game = createGame({ order: "pairs" });
    expect([0, 1, 2].map((seat) => isOnBoard(game, seat))).toEqual([
      true,
      true,
      false,
    ]);
  });

  it.each([
    ["pairs", 44],
    ["circle", 45],
  ])("Final Countdown used on turn 1 in %s wins on turn %i", (order, turn) => {
    const game = createGame({ order });
    expect(turnOfBoardTurn(game, 0, countdownTarget(game))).toBe(turn);
  });

  it("gives the opponents 15 turns to respond", () => {
    for (const order of ["pairs", "circle"]) {
      const game = createGame({ order });
      const list = upcomingFights(game, turnOfBoardTurn(game, 0, 30));
      expect(list.filter((fight) => fight[1] === 0)).toHaveLength(15);
    }
  });

  it("needs only 20 turns with two players left", () => {
    expect(countdownTarget(eliminate(createGame(), [2]))).toBe(20);
  });

  it("covers turns 2, 5 and 8 with Swords of Revealing Light used on turn 1", () => {
    const covered = upcomingFights(createGame({ order: "pairs" }), 18)
      .flatMap((fight, i) => (fight[1] === 0 ? [i + 1] : []))
      .slice(0, 3);
    expect(covered).toEqual([2, 5, 8]);
  });

  // The document: used after turn 22 or so, Final Countdown cannot finish before the limit.
  it.each(["pairs", "circle"])(
    "%s: Final Countdown cannot finish by turn 66 once used late",
    (order) => {
      let game = createGame({ order });
      const inTime = [];
      for (let turn = 1; turn <= 40; turn++) {
        const user = game.fight[0];
        if (turnOfBoardTurn(game, user, 30) <= 66) inTime.push(turn);
        game = endTurn(game, FULL_LP);
      }
      expect(Math.max(...inTime)).toBeGreaterThanOrEqual(21);
      expect(Math.max(...inTime)).toBeLessThanOrEqual(23);
    },
  );
});

// Seeded generator, so a failing game can be replayed.
function randomSource(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
}

describe("random games with eliminations and reversals", () => {
  it.each(["pairs", "circle"])("%s: nobody acts twice in a row", (order) => {
    for (let seed = 1; seed <= 5000; seed++) {
      const random = randomSource(seed);
      let game = createGame({ order });
      let previous = null;
      while (!game.result) {
        const [actor, defender] = game.fight;
        expect(actor, `seed ${seed} turn ${game.turn}`).not.toBe(previous);
        expect(game.alive[actor] && game.alive[defender]).toBe(true);
        previous = actor;
        if (canReverse(game) && random() < 0.2) game = reverseOrder(game);
        if (random() < 0.04) {
          const alive = [0, 1, 2].filter((seat) => game.alive[seat]);
          game = eliminate(game, [alive[Math.floor(random() * alive.length)]]);
        }
        if (!game.result) game = endTurn(game, [3, 2, 1]);
      }
    }
  });

  it("pairs: reversals never cause two attacks between turns", () => {
    for (let seed = 1; seed <= 5000; seed++) {
      const random = randomSource(seed);
      let game = createGame({ order: "pairs" });
      const list = [];
      while (!game.result) {
        list.push(game.fight);
        if (canReverse(game) && random() < 0.3) game = reverseOrder(game);
        game = endTurn(game, [3, 2, 1]);
      }
      for (let seat = 0; seat < 3; seat++) {
        let attacked = 0;
        let acted = false;
        for (const [actor, defender] of list) {
          if (actor === seat) [attacked, acted] = [0, true];
          else if (defender === seat) attacked++;
          if (acted) expect(attacked, `seed ${seed}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

// The most turns a player waits between two of their own, with the order reversed on the turns in `reversals`.
function longestWait(order, reversals) {
  let game = createGame({ order });
  const last = [];
  let longest = 0;
  while (game.turn <= 30) {
    const actor = game.fight[0];
    if (last[actor]) longest = Math.max(longest, game.turn - last[actor] - 1);
    last[actor] = game.turn;
    if (reversals.includes(game.turn)) game = reverseOrder(game);
    game = endTurn(game, FULL_LP);
  }
  return longest;
}

// The document says the longest wait is 4 turns. That holds for one reversal in a game, not for more.
describe("longest wait in Pairs", () => {
  it("is 4 turns after a single reversal, whenever it is used", () => {
    const waits = Array.from({ length: 12 }, (_, i) =>
      longestWait("pairs", [i + 3]),
    );
    expect(Math.max(...waits)).toBe(4);
  });

  it("can be 5 turns after a single reversal in the even order", () => {
    const waits = Array.from({ length: 18 }, (_, i) =>
      longestWait("evenPairs", [i + 3]),
    );
    expect(Math.max(...waits)).toBe(5);
  });

  it("passes 4 with two reversals: turns 5 and 6 make someone wait 6", () => {
    expect(longestWait("pairs", [5, 6])).toBe(6);
  });
});
