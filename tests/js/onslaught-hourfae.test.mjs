// Each Hourfae card's main effect once, on the three-player engine. Skipped when the engine has not been built
// (tools/onslaught_engine/README.md). In Pairs the first turns are A v B, B v A, C v B, A v C, C v A, B v C.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
  SelectIdleCMDAction as I,
} from "../../android/web/vendor/package/dist/index.js";
import {
  onslaughtDeckErrors,
  usablePool,
} from "../../android/web/src/onslaught/onslaught-cards.js";
import {
  CARDS,
  activate,
  attacks,
  count,
  duelWith,
  engine,
  find,
  flipSummon,
  handSize,
  passAnswer,
  passUntil,
  summon,
} from "./onslaught-script.mjs";
import { randomAnswer, randomGame } from "./onslaught-engine.mjs";
import { engines, firstDifference } from "./onslaught-lockstep.mjs";

const HOURFAE = JSON.parse(
  fs.readFileSync(
    new URL("../../assets/data/hourfae-cards.json", import.meta.url),
  ),
);
const id = Object.fromEntries(
  [...HOURFAE.cards, ...HOURFAE.tokens].map((card) => [card.name, card.id]),
);
const ROULETTE = id["Time Roulette Reversed"];
const DETOUR = id["Fairy Ring Detour"];
const TWO_FACED = id["Two-Faced Hourfae"];
const KNIGHT = id["Hourfae Carousel Knight"];
const NOT_YOUR_HOUR = id["Not Your Hour!"];
const COURT = id["Court of the Three Dials"];
const VESPERINE = id["Vesperine, Queen of the Lost Hour"];
const TRINITY = id["Hourfae Trinity - Dawn, Noon and Dusk"];
const FORGOTTEN = id["Forgotten Hourfae"];
const BORROWED = id["Borrowed Hour"];
const WIZARD = id["Wizard of the Thirteenth Hour"];
const BELL = id["Slow Bell of the Hourfae"];
const DELIVERY = id["Changeling Delivery"];
const TOKEN = id["Changeling Token"];
const CROWN = id["Thorn Crown Nobody Wants"];
const BARGAIN = id["Midnight Fairy Bargain"];
const TRICK = id["Trick on the Empty Throne"];
const TIME_WIZARD = 71625222;

const [A, B_SEAT, C] = [0, 1, 2];
const BENCH_SIDE = 4;
const MAX_ANSWERS = 3000;
const LOCKSTEP_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

const set = (duel, side, code, sequence = 0) =>
  duel.addCard(side, code, L.SZONE, sequence, P.FACEDOWN);
const monster = (duel, side, code, sequence = 0, position = P.FACEUP_ATTACK) =>
  duel.addCard(side, code, L.MZONE, sequence, position);
const inHand = (duel, side, code) => duel.addCard(side, code, L.HAND);

// Plays on until `until(duel)` holds at a Main Phase command, saying yes to and activating every card in `wanted`.
function playUntil(duel, until, wanted = [], answer = () => null) {
  for (let answers = 0; answers < MAX_ANSWERS; answers++) {
    const { prompt, result } = duel.run();
    if (result) throw new Error(`The duel ended: ${result.reason}`);
    if (prompt.type === M.SELECT_IDLECMD && until(duel)) return prompt;
    const index = prompt.selects?.findIndex((c) => wanted.includes(c.code));
    if (answer(prompt)) duel.respond(answer(prompt));
    else if (prompt.type === M.SELECT_CHAIN && index >= 0)
      duel.respond({ type: R.SELECT_CHAIN, index });
    else if (prompt.type === M.SELECT_EFFECTYN && wanted.includes(prompt.code))
      duel.respond({ type: R.SELECT_EFFECTYN, yes: true });
    else duel.respond(passAnswer(prompt));
  }
  throw new Error("Nothing more happens");
}
const onTurn = (turn) => (duel) => duel.game.turn >= turn;

// Attacks with the first monster, then plays on to `turn`.
function attackThenPass(duel, prompt, turn, wanted = [], answer = undefined) {
  expect(attacks(duel, prompt).length).toBeGreaterThan(0);
  duel.respond({ type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 });
  return playUntil(duel, onTurn(turn), wanted, answer);
}

// The reversal has been asked for this turn, and the next turn is taken by `actor`.
function expectReversedInto(duel, actor) {
  expect(duel.game.reversing).toBe(true);
  const { turn } = duel.game;
  playUntil(duel, onTurn(turn + 1));
  expect(duel.game.fight[0]).toBe(actor);
}
const done = (duel) => {
  expect(duel.errors).toEqual([]);
  duel.destroy();
};

const describeEngine = engine ? describe : describe.skip;

describeEngine("cards that only reverse", () => {
  it("Time Roulette Reversed reverses at the end of the turn, not before turn 3, and twice cancels out", () => {
    const duel = duelWith((d) => {
      set(d, 0, ROULETTE);
      set(d, 0, ROULETTE, 1);
      set(d, 0, ROULETTE, 2);
    });
    const early = passUntil(duel, 1);
    expect(early.activates.some((c) => c.code === ROULETTE)).toBe(false);
    // Turn 4 is A v C; C would be next.
    let prompt = activate(duel, passUntil(duel, 4), ROULETTE);
    expect(duel.game.reversing).toBe(true);
    prompt = activate(duel, prompt, ROULETTE);
    expect(duel.game.reversing).toBe(false);
    activate(duel, prompt, ROULETTE);
    expectReversedInto(duel, B_SEAT);
    done(duel);
  });

  it("with two players left it draws 1 card instead", () => {
    const duel = duelWith((d) => set(d, 0, ROULETTE));
    passUntil(duel, 3);
    duel.leave(B_SEAT);
    const prompt = playUntil(duel, (d) => d.game.fight[0] === A);
    const before = handSize(duel, A);
    activate(duel, prompt, ROULETTE);
    expect(handSize(duel, A)).toBe(before + 1);
    expect(duel.game.reversing).toBe(false);
    done(duel);
  });

  it("Fairy Ring Detour works in the opponent's turn", () => {
    const duel = duelWith((d) => set(d, 1, DETOUR));
    passUntil(duel, 3);
    // C v B: A would be next.
    playUntil(duel, onTurn(4), [DETOUR]);
    expect(duel.game.fight[0]).toBe(B_SEAT);
    done(duel);
  });

  it("Two-Faced Hourfae reverses when flipped", () => {
    const duel = duelWith((d) =>
      monster(d, 0, TWO_FACED, 0, P.FACEDOWN_DEFENSE),
    );
    flipSummon(duel, passUntil(duel, 4), TWO_FACED);
    expectReversedInto(duel, B_SEAT);
    done(duel);
  });

  it("Hourfae Carousel Knight reverses after destroying a monster", () => {
    const duel = duelWith((d) => {
      monster(d, 0, KNIGHT);
      monster(d, BENCH_SIDE, CARDS.mysticalElf);
    });
    attackThenPass(duel, passUntil(duel, 4), 5, [KNIGHT]);
    expect(duel.game.fight[0]).toBe(B_SEAT);
    done(duel);
  });
});

describeEngine("cards that react to a reversal", () => {
  it("Not Your Hour! stops a waiting reversal and draws", () => {
    const duel = duelWith((d) => {
      set(d, 0, ROULETTE);
      set(d, BENCH_SIDE, NOT_YOUR_HOUR);
    });
    const prompt = passUntil(duel, 4);
    const before = handSize(duel, C);
    const index = prompt.activates.findIndex((c) => c.code === ROULETTE);
    duel.respond({ type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index });
    playUntil(duel, () => true, [NOT_YOUR_HOUR]);
    expect(duel.game.reversing).toBe(false);
    expect(handSize(duel, C)).toBe(before + 1);
    playUntil(duel, onTurn(5));
    expect(duel.game.fight).toEqual([C, A]);
    done(duel);
  });

  it("Court of the Three Dials draws for the player moved back", () => {
    const duel = duelWith((d) => {
      set(d, 0, ROULETTE);
      d.addCard(0, COURT, L.SZONE, 5, P.FACEUP_ATTACK);
    });
    const prompt = passUntil(duel, 4);
    const before = count(duel, C, L.DECK);
    activate(duel, prompt, ROULETTE);
    expectReversedInto(duel, B_SEAT);
    expect(count(duel, C, L.DECK)).toBe(before - 1);
    done(duel);

    // Turn 3 is C v B: A, who would be next, is sitting out and draws once back on the board.
    const waiting = duelWith((d) => {
      set(d, 1, DETOUR);
      d.addCard(1, COURT, L.SZONE, 5, P.FACEUP_ATTACK);
    });
    passUntil(waiting, 3);
    const deck = count(waiting, A, L.DECK);
    playUntil(waiting, ({ game }) => game.turn > 3 && game.fight.includes(A), [
      DETOUR,
    ]);
    const normalDraw = waiting.game.fight[0] === A ? 1 : 0;
    expect(count(waiting, A, L.DECK)).toBe(deck - 1 - normalDraw);
    done(waiting);
  });

  it("Vesperine comes out of the hand in her owner's next turn and destroys a card", () => {
    const duel = duelWith((d) => {
      set(d, 0, ROULETTE);
      inHand(d, 1, VESPERINE);
      monster(d, 0, CARDS.mysticalElf);
    });
    activate(duel, passUntil(duel, 4), ROULETTE);
    // B was sitting out and now attacks A.
    playUntil(duel, onTurn(5), [VESPERINE]);
    expect(duel.game.fight).toEqual([B_SEAT, A]);
    expect(find(duel, B_SEAT, L.MZONE, VESPERINE)).toBeTruthy();
    expect(find(duel, A, L.MZONE, CARDS.mysticalElf)).toBeUndefined();
    done(duel);
  });

  it("Hourfae Trinity attacks everything forward and survives effects reversed", () => {
    const duel = duelWith((d) => {
      monster(d, 0, TRINITY);
      monster(d, BENCH_SIDE, CARDS.mysticalElf);
      monster(d, BENCH_SIDE, CARDS.mysticalElf, 1);
      set(d, 0, ROULETTE);
      set(d, 1, CARDS.darkHole);
    });
    const prompt = activate(duel, passUntil(duel, 4), ROULETTE);
    expect(attacks(duel, prompt)).toHaveLength(1);
    for (let left = 2; left > 0; left--) {
      duel.respond({
        type: R.SELECT_BATTLECMD,
        action: B.SELECT_BATTLE,
        index: 0,
      });
      while (duel.run().prompt.type !== M.SELECT_BATTLECMD)
        duel.respond(passAnswer(duel.run().prompt));
    }
    expect(count(duel, C, L.MZONE)).toBe(0);
    activate(duel, playUntil(duel, onTurn(5)), CARDS.darkHole);
    expect(find(duel, A, L.MZONE, TRINITY)).toBeTruthy();
    done(duel);
  });

  it("Forgotten Hourfae gains 400 ATK for each turn since its controller's last", () => {
    const duel = duelWith((d) => monster(d, 0, FORGOTTEN));
    passUntil(duel, 4);
    expect(find(duel, A, L.MZONE, FORGOTTEN).attack).toBe(1800);
    passUntil(duel, 5);
    expect(find(duel, A, L.MZONE, FORGOTTEN).attack).toBe(1000);
    done(duel);
  });

  it("Borrowed Hour skips two Draw Phases, but not after a reversal", () => {
    for (const reversed of [false, true]) {
      const duel = duelWith((d) => {
        set(d, 0, BORROWED);
        set(d, 0, ROULETTE, 1);
      });
      const main = passUntil(duel, 1);
      const deck = count(duel, A, L.DECK);
      activate(duel, main, BORROWED);
      expect(count(duel, A, L.DECK)).toBe(deck - 2);
      const second = passUntil(duel, 4);
      expect(count(duel, A, L.DECK)).toBe(deck - 2);
      if (reversed) activate(duel, second, ROULETTE);
      playUntil(duel, ({ game }) => game.turn > 4 && game.fight[0] === A);
      expect(count(duel, A, L.DECK)).toBe(deck - (reversed ? 3 : 2));
      done(duel);
    }
  });

  it("Wizard of the Thirteenth Hour is summoned for Time Wizard, and a coin reverses or costs 800 ATK", () => {
    const duel = duelWith((d) => {
      monster(d, 0, TIME_WIZARD);
      inHand(d, 0, WIZARD);
    });
    const prompt = passUntil(duel, 4);
    const before = handSize(duel, C);
    const index = prompt.special_summons.findIndex((c) => c.code === WIZARD);
    duel.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_SPECIAL_SUMMON,
      index,
    });
    const main = playUntil(duel, () => true);
    expect(find(duel, A, L.GRAVE, TIME_WIZARD)).toBeTruthy();
    activate(duel, main, WIZARD);
    const { attack } = find(duel, A, L.MZONE, WIZARD);
    if (duel.game.reversing) expect(attack).toBe(2300);
    else {
      expect(attack).toBe(1500);
      expect(handSize(duel, C)).toBe(before + 1);
    }
    done(duel);
  });
});

describeEngine("counters and other players' boards", () => {
  it("Slow Bell rings after three turns with its owner on the board, and the turn player can push it", () => {
    const duel = duelWith((d) => set(d, 0, BELL));
    // Turns 1 and 2, then A sits out turn 3 and the last counter goes on turn 4.
    activate(duel, passUntil(duel, 1), BELL);
    passUntil(duel, 4);
    expect(find(duel, A, L.SZONE, BELL)).toBeTruthy();
    playUntil(duel, onTurn(5));
    expect(duel.game.fight[0]).toBe(B_SEAT);
    expect(find(duel, A, L.SZONE, BELL)).toBeUndefined();
    done(duel);

    const pushed = duelWith((d) => set(d, 0, BELL));
    const main = activate(pushed, passUntil(pushed, 1), BELL);
    const index = main.activates.findIndex((c) => c.code === BELL);
    pushed.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_ACTIVATE,
      index,
    });
    playUntil(
      pushed,
      () => true,
      [],
      (prompt) =>
        prompt.type === M.SELECT_OPTION && { type: R.SELECT_OPTION, index: 1 },
    );
    expect(pushed.lifePoints[A]).toBe(7500);
    // Two went in turn 1; the last goes in turn 2, when nothing can be reversed yet.
    passUntil(pushed, 3);
    expect(pushed.game.fight[0]).toBe(C);
    expect(find(pushed, A, L.GRAVE, BELL)).toBeTruthy();
    done(pushed);
  });

  it("Changeling Delivery's Token ticks on another board, then blows up and reverses", () => {
    const duel = duelWith((d) => set(d, 0, DELIVERY));
    activate(duel, passUntil(duel, 1), DELIVERY);
    // B's own turns are 2 and 6.
    passUntil(duel, 6);
    expect(duel.lifePoints[B_SEAT]).toBe(7500);
    expect(find(duel, B_SEAT, L.MZONE, TOKEN)).toBeUndefined();
    expect(duel.game.fight).toEqual([B_SEAT, C]);
    expectReversedInto(duel, C);
    done(duel);
  });

  it("a player who destroys the Changeling Token by battle draws", () => {
    const duel = duelWith((d) => {
      set(d, 0, DELIVERY);
      monster(d, BENCH_SIDE, CARDS.archfiendSoldier);
    });
    activate(duel, passUntil(duel, 1), DELIVERY);
    const prompt = passUntil(duel, 3);
    const before = count(duel, C, L.DECK);
    attackThenPass(duel, prompt, 4);
    expect(find(duel, B_SEAT, L.MZONE, TOKEN)).toBeUndefined();
    expect(count(duel, C, L.DECK)).toBe(before - 1);
    done(duel);
  });

  it("Thorn Crown goes round the table and costs its fifth holder 2000 LP", () => {
    const duel = duelWith((d) => inHand(d, 0, CROWN));
    summon(duel, passUntil(duel, 1), CROWN);
    passUntil(duel, 2);
    expect(find(duel, B_SEAT, L.MZONE, CROWN)).toBeTruthy();
    const total = () => duel.lifePoints.reduce((sum, lp) => sum + lp, 0);
    for (let turn = 3; total() === 24000 && turn < 40; turn++)
      passUntil(duel, turn);
    expect([...duel.lifePoints].sort()).toEqual([6000, 8000, 8000]);
    expect(find(duel, A, L.GRAVE, CROWN)).toBeTruthy();
    done(duel);
  });

  it("Midnight Fairy Bargain: the attacker ends the Battle Phase or lets the order reverse", () => {
    for (const choice of [0, 1]) {
      const duel = duelWith((d) => {
        monster(d, 0, CARDS.archfiendSoldier);
        set(d, BENCH_SIDE, BARGAIN);
      });
      const prompt = passUntil(duel, 4);
      const hands = handSize(duel, C);
      attackThenPass(
        duel,
        prompt,
        5,
        [BARGAIN],
        ({ type }) =>
          type === M.SELECT_OPTION && { type: R.SELECT_OPTION, index: choice },
      );
      expect(duel.game.fight[0]).toBe(choice ? B_SEAT : C);
      expect(duel.lifePoints[C]).toBe(choice ? 6100 : 8000);
      if (!choice) expect(handSize(duel, C)).toBeGreaterThan(hands);
      done(duel);
    }
  });

  it("Trick on the Empty Throne: the player sitting out takes half", () => {
    const duel = duelWith((d) => {
      monster(d, 0, CARDS.archfiendSoldier);
      set(d, BENCH_SIDE, TRICK);
    });
    attackThenPass(duel, passUntil(duel, 4), 5, [TRICK]);
    expect(duel.lifePoints).toEqual([8000, 7050, 8000]);
    // The engine agrees once B is back.
    passUntil(duel, 6);
    duel.lua(
      `if Duel.GetLP(${duel.sideOf(B_SEAT)})~=7050 then error("LP") end`,
    );
    done(duel);
  });
});

describeEngine("lockstep", () => {
  it("two clients agree on random duels full of Hourfae cards", () => {
    const own = HOURFAE.cards.map((card) => card.id);
    for (const seed of LOCKSTEP_SEEDS) {
      const games = engines.map((copy) => {
        const deckPool = copy.deckPool.map((deck) => ({
          ...deck,
          main: [...own, ...deck.main.slice(own.length)],
        }));
        return randomGame({ ...copy, deckPool }, seed, "pairs");
      });
      const difference = firstDifference(
        games.map(({ duel }) => duel),
        ({ prompt }, copy) =>
          randomAnswer(prompt, games[copy].random, engines[copy].cardData),
      );
      expect(difference, `seed ${seed}`).toBeNull();
      games.forEach(({ duel }) => done(duel));
    }
  });
});

describe("the Deck rules for Hourfae cards", () => {
  it("allow 1 copy of each and 3 that reverse, and trim a pool to that", () => {
    const four = HOURFAE.cards.filter((card) => card.reverses).slice(0, 4);
    const deck = { main: [COURT, COURT, ...four.map((card) => card.id)] };
    expect(onslaughtDeckErrors(deck, HOURFAE.cards)).toHaveLength(2);
    const pool = usablePool({ main: [] }, deck.main, HOURFAE.cards);
    expect(onslaughtDeckErrors({ main: pool }, HOURFAE.cards)).toEqual([]);
    expect(pool).toHaveLength(4);
  });
});
