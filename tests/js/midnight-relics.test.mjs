// Midnight Games relics through the real three-seat engine, using the same Lua as Draft rooms.
import { describe, expect, it } from "vitest";
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgPosition as P,
  OcgResponseType as R,
  SelectIdleCMDAction as I,
  SelectBattleCMDAction as B,
} from "../../android/web/vendor/package/dist/index.js";
import { python } from "./helpers/block_duel.mjs";
import {
  CARDS,
  activate,
  attackOffering,
  attacks,
  duelWith,
  engine,
  find,
  handSize,
  passAnswer,
  passUntil,
  summon,
} from "./onslaught-script.mjs";

const describeEngine = engine ? describe : describe.skip;
const START_LP = 8000;
const { darkHole, geminiElf, mysticalElf, summonedSkull, upstartGoblin } =
  CARDS;
const monster = (d, seat, code, slot = 0) =>
  d.addCard(seat, code, L.MZONE, slot, P.FACEUP_ATTACK);
const inHand = (d, seat, code) => d.addCard(seat, code, L.HAND);
const has = (d, seat, location, code) => Boolean(find(d, seat, location, code));
const scripts = engine
  ? python(
      "import passives,midnight_relics as mg; print(json.dumps({k:[passives.seat_script({'curses':[],'challenge_level':0,'character':0,'artifacts':[k]},s) for s in (0,1)] for k,*_ in mg.ROWS}))",
      null,
    )
  : {};
const relic = (key, setup, options = {}, side = 0) =>
  duelWith(setup, {
    relicScripts: side ? [null, scripts[key][1]] : [scripts[key][0]],
    ...options,
  });

describeEngine("Midnight Games relics in Draft", () => {
  it("Boomerang returns the first Normal Spell at that turn's end", () => {
    const d = relic("boomerang", (d) => {
      inHand(d, 0, darkHole);
      monster(d, 1, mysticalElf);
    });
    activate(d, passUntil(d, 1), darkHole);
    expect(has(d, 0, L.GRAVE, darkHole)).toBe(true);
    passUntil(d, 2);
    expect(has(d, 0, L.HAND, darkHole)).toBe(true);
    expect(d.errors).toEqual([]);
  });

  it("Tin-Can Telephone shows one of the current opponent's hand cards to its owner", () => {
    const d = relic("tin_can_telephone", undefined, {}, 1);
    passUntil(d, 2);
    const looks = d.messages.filter((m) => m.type === M.CONFIRM_CARDS);
    expect(looks).toHaveLength(1);
    expect(looks[0].player).toBe(1);
    expect(looks[0].cards).toMatchObject([
      { controller: 0, location: L.HAND, code: mysticalElf },
    ]);
    expect(d.errors).toEqual([]);
  });

  it("Hide Under The Covers blocks the opponent's attacks at 2000 LP", () => {
    const d = relic(
      "hide_under_the_covers",
      (d) => {
        monster(d, 1, geminiElf);
      },
      { startingLP: 2000 },
    );
    expect(attacks(d, passUntil(d, 2))).toHaveLength(0);
    expect(d.errors).toEqual([]);
  });

  it("Training Wheels protects a face-up Normal Summon through battle", () => {
    const d = relic("training_wheels", (d) => {
      inHand(d, 0, geminiElf);
      monster(d, 1, summonedSkull);
    });
    summon(d, passUntil(d, 1), geminiElf);
    attackOffering(d, passUntil(d, 2), 0, 3);
    expect(has(d, 0, L.MZONE, geminiElf)).toBe(true);
    expect(d.lifePoints[0]).toBe(START_LP - 600);
    expect(d.errors).toEqual([]);
  });

  it("Monster Under the Bed summons a defender when attacked directly", () => {
    const d = relic("monster_under_the_bed", (d) => monster(d, 1, geminiElf));
    expect(attacks(d, passUntil(d, 2))).toHaveLength(1);
    d.respond({ type: R.SELECT_BATTLECMD, action: B.SELECT_BATTLE, index: 0 });
    for (let tries = 0; tries < 10; tries++) {
      const { prompt } = d.run();
      if (find(d, 0, L.MZONE, mysticalElf)) break;
      d.respond(passAnswer(prompt));
    }
    expect(d.errors).toEqual([]);
    expect(find(d, 0, L.MZONE, mysticalElf)?.position).toBe(P.FACEUP_DEFENSE);
  });

  it("Participation Ribbon draws or heals once after a battle loss", () => {
    const d = relic("participation_ribbon", (d) => {
      monster(d, 0, geminiElf);
      monster(d, 1, summonedSkull);
    });
    const ready = passUntil(d, 2);
    const hand = handSize(d, 0);
    attackOffering(d, ready, 0, 3);
    expect(has(d, 0, L.GRAVE, geminiElf)).toBe(true);
    const tosses = d.messages.filter((m) => m.type === M.TOSS_COIN);
    expect(tosses).toHaveLength(1);
    const heads = Boolean(tosses[0].results[0]);
    expect(handSize(d, 0)).toBe(hand + Number(heads));
    expect(d.lifePoints[1]).toBe(START_LP + (heads ? 0 : 500));
    expect(d.errors).toEqual([]);
  });

  it("Hand-Me-Downs gives a Tribute Summon 300 ATK for its tribute", () => {
    const d = relic("hand_me_downs", (d) => {
      monster(d, 0, mysticalElf);
      inHand(d, 0, summonedSkull);
    });
    summon(d, passUntil(d, 1), summonedSkull);
    expect(find(d, 0, L.MZONE, summonedSkull)?.attack).toBe(2800);
    expect(d.errors).toEqual([]);
  });

  it("Dessert First draws three at once and skips its next three draws", () => {
    const d = relic("dessert_first");
    passUntil(d, 1);
    const draws = () => d.messages.filter((m) => m.type === M.DRAW);
    expect(draws().some((m) => m.player === 0 && m.drawn.length === 3)).toBe(
      true,
    );
    passUntil(d, 4);
    expect(handSize(d, 0)).toBe(6);
    expect(d.errors).toEqual([]);
  });

  it("Table Flip charges 80% after a three-card destruction and clears the surviving field", () => {
    const d = relic("table_flip", (d) => {
      for (let i = 0; i < 3; i++) monster(d, 0, mysticalElf, i);
      d.addCard(1, upstartGoblin, L.SZONE, 0, P.FACEDOWN);
      inHand(d, 0, darkHole);
    });
    const ready = passUntil(d, 1);
    d.respond({
      type: R.SELECT_IDLECMD,
      action: I.SELECT_ACTIVATE,
      index: ready.activates.findIndex((c) => c.code === darkHole),
    });
    for (let tries = 0; tries < 30; tries++) {
      const { prompt } = d.run();
      if (prompt.type === M.SELECT_IDLECMD) break;
      d.respond(
        prompt.type === M.SELECT_YESNO
          ? { type: R.SELECT_YESNO, yes: true }
          : passAnswer(prompt),
      );
    }
    expect(d.lifePoints[0]).toBe(1600);
    expect(has(d, 1, L.GRAVE, upstartGoblin)).toBe(true);
    expect(d.errors).toEqual([]);
  });
});
