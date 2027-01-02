// Relics in three-player duels: each rule of "Relics" in draft-onslaught.md, played on the engine. Skipped when the
// engine has not been built (tools/onslaught_engine/README.md). In Pairs the turns are A v B, B v A, C v B, A v C,
// C v A, B v C.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
  OcgQueryFlags as Q,
} from "../../android/web/vendor/package/dist/index.js";
import { BENCHES } from "../../android/web/src/onslaught/onslaught-duel.js";
import {
  CARDS,
  count,
  duelWith,
  engine,
  find,
  handSize,
  passUntil,
  summon,
} from "./onslaught-script.mjs";
import { randomAnswer, randomSource } from "./onslaught-engine.mjs";

const SHADOW = JSON.parse(
  fs.readFileSync(
    new URL("../../assets/data/onslaught-shadow-relics.json", import.meta.url),
  ),
);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ELF_ATK = 800;
const SWORD_ATK = 100;
const FLAME = 200;
const START = 8000;
const RANDOM_ANSWERS = 300;
const PARACIDE = 27911549;

// The duel's relic scripts, as the client gets them (draft_relics.onslaught_setup).
function relicScripts(relics, clean) {
  const code = [
    "import glob,json,os,sys",
    "sys.path[:0]=[d for d in glob.glob('game/*') if os.path.isdir(d)]+['game']",
    "import draft_relics",
    "print(json.dumps(draft_relics.onslaught_setup(json.loads(sys.argv[1]))))",
  ].join("\n");
  const value = {
    relics,
    clean,
    characters: [0, 1, 2],
    decks: [0, 1, 2].map(() => ({ main: [CARDS.mysticalElf], extra: [] })),
    seed: 1,
  };
  return JSON.parse(
    execFileSync("python", ["-B", "-c", code, JSON.stringify(value)], {
      cwd: ROOT,
      encoding: "utf8",
    }),
  );
}

// The duel options those relics give: their scripts, and a card fewer in hand where a relic says so.
function setupOptions(relics, clean) {
  const { scripts, fewer } = relicScripts(relics, clean);
  return {
    relicScripts: scripts,
    curses: fewer.map((seat) => ({ seat, curse: "short_handed" })),
  };
}

// A duel with `relics` per seat and a Mystical Elf face-up on every seat's field.
function duel(relics, { elves = true, clean } = {}) {
  return duelWith(
    (d) => {
      if (!elves) return;
      for (const side of [0, 1, BENCHES[0]])
        d.addCard(side, CARDS.mysticalElf, L.MZONE, 0, P.FACEUP_ATTACK);
    },
    setupOptions(relics, clean),
  );
}

// Some shadow relics force attacks, so these duels answer at random (legally) rather than passing.
function playRandomly(d) {
  const random = randomSource(1);
  for (
    let answers = 0;
    answers < RANDOM_ANSWERS && d.game.turn < 4;
    answers++
  ) {
    const { prompt, result } = d.run();
    if (result) return;
    d.respond(randomAnswer(prompt, random, engine.cardData));
  }
}

const atk = (d, seat) => find(d, seat, L.MZONE, CARDS.mysticalElf).attack;

describe.skipIf(!engine)("relics in a three-player duel", () => {
  it("apply a passive only to their owner, only while the owner is on the board", () => {
    const d = duel([[], [], ["sword"]]);
    passUntil(d, 1);
    expect([atk(d, 0), atk(d, 1), atk(d, 2)]).toEqual([800, 800, ELF_ATK]);
    passUntil(d, 3);
    expect([atk(d, 1), atk(d, 2)]).toEqual([ELF_ATK, ELF_ATK + SWORD_ATK]);
    passUntil(d, 4);
    expect([atk(d, 0), atk(d, 2)]).toEqual([ELF_ATK, ELF_ATK + SWORD_ATK]);
    passUntil(d, 6);
    expect([atk(d, 1), atk(d, 2)]).toEqual([ELF_ATK, ELF_ATK + SWORD_ATK]);
    expect(d.errors).toEqual([]);
  });

  it("play the changed and no-drawback shadow relics", () => {
    const changed = duel([["cursed_ritual_scar"], [], []]);
    passUntil(changed, 1);
    expect(atk(changed, 0)).toBe(ELF_ATK + 300);
    const whole = duel([["cursed_cracked_sword"], ["cursed_blood_crown"], []]);
    passUntil(whole, 2);
    expect([atk(whole, 0), atk(whole, 1)]).toEqual([1100, 1300]);
    // Blood Crown without its drawback takes no damage at its owner's End Phase.
    const clean = duel([["cursed_blood_crown"], [], []], {
      clean: [["cursed_blood_crown"], [], []],
    });
    passUntil(clean, 2);
    expect(atk(clean, 0)).toBe(ELF_ATK + 500);
    expect(clean.lifePoints[0]).toBe(START);
    expect([...changed.errors, ...whole.errors, ...clean.errors]).toEqual([]);
  });

  it("load every shadow relic, with and without its drawback", () => {
    const keys = Object.keys(SHADOW);
    const separable = keys.filter((key) => SHADOW[key].drop);
    for (const [held, clean] of [
      [keys, []],
      [separable, separable],
    ])
      for (let first = 0; first < held.length; first += 3) {
        const seats = [0, 1, 2].map((seat) =>
          held.slice(first + seat, first + seat + 1),
        );
        const d = duel(seats, {
          clean: seats.map((own) => own.filter((key) => clean.includes(key))),
        });
        playRandomly(d);
        expect(d.errors, seats.flat().join()).toEqual([]);
      }
  }, 120_000);

  it.each([0, 2])(
    "put a Parasite Paracide into both opponents' Decks at the start (owner: seat %i)",
    (owner) => {
      const relics = [[], [], []];
      relics[owner] = ["parasite_infestation"];
      const d = duel(relics, { elves: false });
      passUntil(d, 1);
      const held = [0, 1, 2].map((seat) =>
        [L.DECK, L.HAND, L.MZONE, L.GRAVE].reduce(
          (sum, location) =>
            sum +
            d.cards(seat, location, Q.CODE).filter((c) => c?.code === PARACIDE)
              .length,
          0,
        ),
      );
      expect(held).toEqual([0, 1, 2].map((seat) => (seat === owner ? 0 : 1)));
      expect(d.errors).toEqual([]);
    },
  );

  it("take a card from the opening hand for Premature Triumph and Set It Up", () => {
    const d = duel([["cursed_set_it_up"], ["cursed_premature_triumph"], []], {
      elves: true,
    });
    const plain = duel([[], [], []]);
    passUntil(d, 3);
    passUntil(plain, 3);
    expect([0, 1, 2].map((s) => handSize(plain, s) - handSize(d, s))).toEqual([
      1, 1, 0,
    ]);
    expect(atk(d, 0)).toBe(ELF_ATK + (d.sideOf(0) === BENCHES[0] ? 0 : 200));
    expect(d.errors).toEqual([]);
  });

  it("aim at whoever the owner is facing", () => {
    const d = duel([["flame"], [], []], { elves: false });
    passUntil(d, 2);
    expect(d.lifePoints).toEqual([START, START - FLAME, START]);
    passUntil(d, 5);
    expect(d.lifePoints).toEqual([START, START - FLAME, START - FLAME]);
    expect(d.errors).toEqual([]);
  });

  it("follow a seat that starts on the bench", () => {
    const d = duel([[], [], ["flame"]], { elves: false });
    passUntil(d, 3);
    expect(d.lifePoints).toEqual([START, START, START]);
    passUntil(d, 4);
    expect(d.lifePoints).toEqual([START, START - FLAME, START]);
    expect(d.errors).toEqual([]);
  });

  it("count a once-per-Duel effect once per game, not once per opponent", () => {
    // Echo Glass adds a card the first time an opponent summons. Turn 2 is B's, turn 5 is C's, both facing A.
    const hands = [["echo_glass"], []].map((relics) => {
      const d = duel([relics, [], []], { elves: false });
      for (const turn of [2, 5]) {
        summon(d, passUntil(d, turn), CARDS.mysticalElf);
      }
      passUntil(d, 6);
      expect(d.errors).toEqual([]);
      // The added card may be discarded at an End Phase for hand size.
      return handSize(d, 0) + count(d, 0, L.GRAVE);
    });
    expect(hands[0] - hands[1]).toBe(1);
  });
});
