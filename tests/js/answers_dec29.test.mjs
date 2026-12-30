// The user's answers of 2026-12-29: mandatory Machine Token relics, Deck cards a player looked at in their own duel log,
// slurs blocked in online chat, and the paused Pixel Art look.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MobileDuel } from "../../android/web/src/engine/duel.js";
import { M, L, R, I } from "../../android/web/src/engine/engine.js";
import { seatLogs } from "../../android/web/src/engine/tag-duel.js";
import { readChatFrame } from "../../android/web/src/multiplayer/chat-core.js";
import { hasSlur } from "../../android/web/src/multiplayer/chat-filter.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const json = (file) =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^\uFEFF/, ""),
  );
const meta = json("android/web/public/content.json");
const id = (name) => meta.cards.find((card) => card.name === name).id;
const START_LP = 8000,
  DECK_SIZE = 40,
  HAND_SIZE = 5;
const KURIBOH = id("Kuriboh"),
  CANNON = id("Cannon Soldier"),
  MAHARAGHI = id("Maharaghi"),
  LIMITER_REMOVAL = id("Limiter Removal");
const CLONE_TOKEN = 190000059; // the relics' own Token (data/custom-tokens.json)
const CANNON_ATK = 1400; // doubled by Limiter Removal, then halved for the copy
const TOKEN_RELICS = ["machine_duplication", "machine_kings_coating"];
const scripts = JSON.parse(
  execFileSync(
    path.join(ROOT, "python/python.exe"),
    [
      "-B",
      "-c",
      "import sys,json;sys.path.insert(0,'game');import game_path;game_path.install();import passives\n" +
        `print(json.dumps({k:passives.script({'curses':[],'challenge_level':0,'character':0,'artifacts':[k]},telemetry=False) for k in ${JSON.stringify(TOKEN_RELICS)}}))`,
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
// Plays `turns` turns with `code` on player 0's field from the start; `seen` gets every prompt before it is answered.
// `answer` may answer a prompt itself.
function play(
  code,
  { script = "", turns = 1, seen = () => {}, answer = () => null },
) {
  const setup = `local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_DRAW) s:SetOperation(function(e) e:Reset() Duel.MoveToField(Duel.CreateToken(0,${code}),0,0,LOCATION_MZONE,POS_FACEUP_ATTACK,true) end) Duel.RegisterEffect(s,0)`;
  const deck = Array.from({ length: DECK_SIZE }, () => KURIBOH);
  duel.start(
    deck,
    deck,
    START_LP,
    START_LP,
    HAND_SIZE,
    HAND_SIZE,
    [],
    [],
    `${setup}\n${script}`,
  );
  for (let i = 0; i < 2000 && duel.pending && duel.turn <= turns; i++) {
    const prompt = duel.pending;
    seen(prompt);
    const own = answer(prompt);
    if (own) duel.respond(own);
    else if (prompt.type === M.SELECT_IDLECMD)
      duel.respond({
        type: R.SELECT_IDLECMD,
        action: prompt.to_ep ? I.TO_EP : I.TO_BP,
        index: null,
      });
    else duel.respond(duel.auto());
  }
}

describe("Machine Token relics", () => {
  it.each(TOKEN_RELICS)("%s always copies a Machine monster", (relic) => {
    let least = null;
    play(CANNON, {
      script: scripts[relic],
      seen: (prompt) => {
        if (prompt.type === M.SELECT_CARD && prompt.player === 0)
          least = prompt.min;
      },
    });
    expect(least === null || least === 1).toBe(true);
    const tokens = duel
      .query(0, L.MZONE)
      .filter((card) => card?.code && card.code !== CANNON);
    expect(tokens).toHaveLength(1);
  });
  // User, 2026-12-30: at the very start of the End Phase, so before Limiter Removal destroys the monster it doubled.
  it.each([
    ["machine_duplication", CANNON_ATK],
    ["machine_kings_coating", null],
  ])("%s copies before End Phase effects destroy the monster", (relic, atk) => {
    const limiter = `local l=Effect.GlobalEffect() l:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) l:SetCode(EVENT_PHASE_START|PHASE_MAIN1) l:SetOperation(function(e) e:Reset() Duel.MoveToField(Duel.CreateToken(0,${LIMITER_REMOVAL}),0,0,LOCATION_SZONE,POS_FACEDOWN,true) end) Duel.RegisterEffect(l,0)`;
    let used = false;
    play(CANNON, {
      script: `${limiter}\n${scripts[relic]}`,
      answer: (prompt) => {
        const index =
          prompt.type === M.SELECT_IDLECMD && prompt.player === 0
            ? prompt.activates.findIndex((c) => c.code === LIMITER_REMOVAL)
            : -1;
        if (index < 0) return null;
        used = true;
        return { type: R.SELECT_IDLECMD, action: I.SELECT_ACTIVATE, index };
      },
    });
    expect(used).toBe(true);
    const field = duel.query(0, L.MZONE).filter((card) => card?.code);
    expect(field.map((card) => card.code)).toEqual([CLONE_TOKEN]);
    if (atk) expect(field[0].attack).toBe(atk);
  });
});

describe("Deck cards a player looked at", () => {
  const look = (player) => ({
    type: M.CONFIRM_CARDS,
    player,
    cards: [
      { location: L.DECK, controller: player, sequence: 0, code: MAHARAGHI },
    ],
  });
  it("are named in the player's log, never for the CPU", () => {
    play(KURIBOH, {});
    duel.logDeckLook(look(0));
    expect(duel.logs[0]).toBe("You · Looked at Maharaghi");
    const before = duel.logs.length;
    duel.logDeckLook(look(1));
    expect(duel.logs).toHaveLength(before);
  });
  it("stay hidden from the other player online", () => {
    const logs = [
      "You · Looked at Maharaghi",
      "Opponent · Looked at Kuriboh",
      "You · Drew Kuriboh (revealed)",
    ];
    expect(seatLogs(logs, 0)).toEqual([
      "You · Looked at Maharaghi",
      "Opponent · Looked at cards",
      "You · Drew Kuriboh (revealed)",
    ]);
    expect(seatLogs(logs, 1)).toEqual([
      "Opponent · Looked at cards",
      "You · Looked at Kuriboh",
      "Opponent · Drew Kuriboh (revealed)",
    ]);
  });
});

describe("slurs in online chat", () => {
  it.each([
    "nigger",
    "Yall niggers or jews?",
    "n1gg3r",
    "N I G G E R",
    "n.i.g.g.e.r",
    "niiiiggggaaa",
    "you faggot!",
    "k1ke",
    "n!gger!",
    "nigg4",
    "faggot1",
    "Heil Hitler",
  ])("blocks %s", (text) => {
    expect(hasSlur(text)).toBe(true);
    expect(readChatFrame({ t: "chat", id: "a", seq: 1, text })).toBeNull();
  });
  it.each([
    "shit, fuck this",
    "Nice one tard",
    "Mago Negro",
    "je suis en retard",
    "raccoon tycoon in Niger, suspicious spice",
    "snigger",
    "I a m o k a y",
    "gg wp 1900 ATK vs 3000",
    "Scunthorpe chinking cookies",
  ])("allows %s", (text) => expect(hasSlur(text)).toBe(false));
  it("allows every card and duelist name in every language", () => {
    const names = [
      ...meta.cards.map((card) => card.name),
      ...meta.characters.map((character) => character.name),
    ];
    const folder = path.join(ROOT, "android/web/public/i18n");
    for (const file of fs
      .readdirSync(folder)
      .filter((name) => name.endsWith(".json")))
      names.push(
        ...Object.values(json(`android/web/public/i18n/${file}`).cards).map(
          ([name]) => name,
        ),
      );
    expect(names.length).toBeGreaterThan(10000);
    expect(names.filter((name) => name && hasSlur(name))).toEqual([]);
  });
});
