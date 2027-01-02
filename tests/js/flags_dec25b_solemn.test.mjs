// Review Dec 25 (b), item 17 (Discord): the CPU plays around the player's Solemn Relic in a chain window too. The relic
// negates the CPU's first negatable activation once per Duel, so with a cheaper Trap to chain, that one goes first and
// the stronger one resolves after it (duel.negateBaitFirst). Real duels: the player's Gemini Elf attacks directly into
// the CPU's Set Waboku and Magic Cylinder. The relic is the player's (seat 0), so only the CPU seat (1) plays around it.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  MobileDuel,
  M,
  L,
  R,
  I,
  B,
} from "../../android/web/src/engine/duel.js";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const json = (p) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, p), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const cards = [...meta.cards, ...(meta.tokenCards || [])];
const id = (name) => meta.cards.find((c) => c.name === name).id;
const POS_FACEUP_ATTACK = 1;
const POS_FACEDOWN = 8;
const ATTACK_TURN = 3;
const STEP_LIMIT = 600;
const START_LP = 8000;
const GEMINI_ELF_ATK = 1900;

const script = (keys) =>
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        `sys.stdout.write(passives.script({'curses':[],'challenge_level':0,'character':0,'artifacts':${JSON.stringify(keys)}},telemetry=False))`,
    ],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  );

// The player attacks once on turn 3 and otherwise passes; the CPU answers with its own policy (duel.auto).
async function attackIntoTraps(relics) {
  const duel = await new MobileDuel(cards).init([
    json("android/web/public/engine-data.json"),
    json("android/web/public/scripts.json"),
  ]);
  const core = duel.core,
    startDuel = core.startDuel;
  core.startDuel = function (h) {
    core.startDuel = startDuel;
    const place = (controller, name, location, sequence, position) =>
      core.duelNewCard(h, {
        team: controller,
        duelist: 0,
        controller,
        owner: controller,
        code: id(name),
        location,
        sequence,
        position,
      });
    place(1, "Waboku", L.SZONE, 0, POS_FACEDOWN);
    place(1, "Magic Cylinder", L.SZONE, 1, POS_FACEDOWN);
    place(0, "Gemini Elf", L.MZONE, 0, POS_FACEUP_ATTACK);
    return startDuel.call(this, h);
  };
  const filler = Array(40).fill(id("Pot of Greed"));
  let state = duel.start(
      filler,
      filler,
      START_LP,
      START_LP,
      5,
      7,
      [],
      [],
      script(relics),
      0,
    ),
    attacked = false;
  for (
    let i = 0;
    i < STEP_LIMIT && !state.finished && duel.turn <= ATTACK_TURN;
    i++
  ) {
    const m = duel.pending;
    if (!m) break;
    let r = duel.auto();
    if (m.player === 0 && m.type === M.SELECT_IDLECMD)
      r = {
        type: R.SELECT_IDLECMD,
        action: duel.turn === ATTACK_TURN && !attacked ? I.TO_BP : I.TO_EP,
        index: null,
      };
    else if (m.player === 0 && m.type === M.SELECT_BATTLECMD) {
      const attack = !attacked && m.attacks?.length;
      attacked ||= Boolean(attack);
      r = attack
        ? { type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 }
        : { type: R.SELECT_BATTLECMD, action: B.TO_EP, index: null };
    } else if (m.player === 0 && m.type === M.SELECT_CHAIN)
      r = { type: R.SELECT_CHAIN, index: null };
    else if (m.player === 1 && m.type === M.SELECT_IDLECMD)
      r = { type: R.SELECT_IDLECMD, action: I.TO_EP, index: null };
    state = duel.respond(r);
  }
  const grave = duel
    .query(1, L.GRAVE)
    .filter(Boolean)
    .map((c) => duel.name(c.code));
  const negations = duel.logs.filter((line) => /was negated\.$/.test(line));
  return { attacked, lp: [...duel.lp], grave, negations };
}

describe("review Dec 25b CPU: Solemn Relic in a chain window", () => {
  it("17: Waboku goes first into the relic, so Magic Cylinder resolves", async () => {
    const r = await attackIntoTraps(["solemn_relic"]);
    expect(r.attacked).toBe(true);
    expect(r.grave).toEqual(
      expect.arrayContaining(["Waboku", "Magic Cylinder"]),
    );
    expect(r.lp[0]).toBe(START_LP - GEMINI_ELF_ATK); // the old order lost Magic Cylinder and took no damage back
    expect(r.negations).toEqual(["Opponent’s Waboku was negated."]);
  }, 240_000);

  it("17 control: without the relic, Magic Cylinder alone answers and Waboku stays Set", async () => {
    const r = await attackIntoTraps([]);
    expect(r.lp[0]).toBe(START_LP - GEMINI_ELF_ATK);
    expect(r.grave).toEqual(["Magic Cylinder"]);
    expect(r.negations).toEqual([]);
  }, 240_000);
});
