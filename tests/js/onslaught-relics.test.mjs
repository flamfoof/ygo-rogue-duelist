// Relics in three-player duels: each rule of "Relics" in draft-onslaught.md, played on the engine. Skipped when the
// engine has not been built (tools/onslaught_engine/README.md). In Pairs the turns are A v B, B v A, C v B, A v C,
// C v A, B v C.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgPosition as P,
} from "../../android/web/vendor/package/dist/index.js";
import { BENCH } from "../../android/web/src/onslaught/onslaught-duel.js";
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

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ELF_ATK = 800;
const SWORD_ATK = 100;
const FLAME = 200;
const START = 8000;

// The duel's relic scripts, as the client gets them (draft_relics.onslaught_setup).
function relicScripts(relics, clean) {
  const code = [
    "import glob,json,os,sys",
    "sys.path[:0]=[d for d in glob.glob('game/*') if os.path.isdir(d)]+['game']",
    "import draft_relics",
    "print(json.dumps(draft_relics.onslaught_setup(json.loads(sys.argv[1]))['scripts']))",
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

// A duel with `relics` per seat and a Mystical Elf face-up on every seat's field.
function duel(relics, { elves = true, clean } = {}) {
  return duelWith(
    (d) => {
      if (!elves) return;
      for (const side of [0, 1, BENCH])
        d.addCard(side, CARDS.mysticalElf, L.MZONE, 0, P.FACEUP_ATTACK);
    },
    { relicScripts: relicScripts(relics, clean) },
  );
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
