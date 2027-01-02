// The Mod Maker's editor and preview against the game: every block case is opened as Blockly blocks and saved again
// unchanged, its preview text and its EDOPro script say what the game's own Python writes.
import { beforeAll, describe, expect, it } from "vitest";
import { buildCards, buildRelics, python } from "./helpers/block_duel.mjs";
import { loadMaker } from "./helpers/maker_blocks.mjs";
import { splitEffect } from "../../mod-maker/mod-block-text.js";
import { CASES } from "./helpers/mod_block_cases.mjs";
import { CHANGED_CASES } from "./helpers/mod_block_changed_cases.mjs";
import { RELIC_CASES } from "./helpers/mod_block_relic_cases.mjs";

const TIMEOUT = 60000;
const LISTS = ["conds", "costs", "acts", "limits", "others"];
const CARD_CASES = [...CASES, ...CHANGED_CASES];
const TYPES = {
  m: ["Effect Monster", "Warrior"],
  s_normal: ["Spell Card", "Normal"],
  s_cont: ["Spell Card", "Continuous"],
  s_quick: ["Spell Card", "Quick-Play"],
  s_field: ["Spell Card", "Field"],
  s_equip: ["Spell Card", "Equip"],
  t_normal: ["Trap Card", "Normal"],
  t_cont: ["Trap Card", "Continuous"],
};
let maker;
beforeAll(async () => {
  maker = await loadMaker();
}, TIMEOUT);

// Real cards the editor has always saved with a name or code spelled its own way (Marshmallon, Tricky Token...).
const RESPELLED = ["18378582", "47150851", "66865880", "75622824", "87621407"];
const effectsOf = (one) => one.effects || [one.effect];
function cardOf(one) {
  const [type, race] = TYPES[one.slot || "s_normal"] || TYPES.m;
  return {
    id: 201000001,
    name: "Test Card",
    type,
    race,
    effects: effectsOf(one),
  };
}
// The settings a block really has: an empty one, or one at its default, is the same as leaving it out.
const isBlank = (value) =>
  value === undefined ||
  value === "" ||
  value === false ||
  (Array.isArray(value) && !value.length);
function plain(piece) {
  if (Array.isArray(piece)) return piece.map(plain);
  if (!piece || typeof piece !== "object") return piece;
  const spec = maker.text.specOf(piece);
  const full = spec ? maker.text.filled(piece) : piece;
  return Object.fromEntries(
    Object.entries(full)
      .filter(
        ([key, value]) =>
          !isBlank(value) && !(key === "monster" && value === "any"),
      )
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, value]) => [key, plain(value)]),
  );
}
const lists = (effect) =>
  Object.fromEntries(LISTS.map((list) => [list, plain(effect[list] || [])]));
// The cases whose two sides differ, by name.
const different = (cases, left, right) =>
  cases.flatMap((one, i) => {
    const [a, b] = [left(one, i), right(one, i)];
    return JSON.stringify(a) === JSON.stringify(b)
      ? []
      : [{ case: one.name, maker: a, game: b }];
  });

describe("card blocks", () => {
  it(
    "open in the editor and save unchanged",
    () => {
      const wrong = different(
        CARD_CASES,
        (one) => maker.editor.roundTrip("card", cardOf(one)).map(lists),
        (one) => effectsOf(one).map(lists),
      );
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  it(
    "read in the preview as the game writes them",
    () => {
      const built = buildCards(CARD_CASES);
      const wrong = different(
        CARD_CASES,
        // the preview puts each effect on a line of its own
        (one) =>
          maker.studio
            .effectText(effectsOf(one), cardOf(one))
            .replace(/\n(?!●)/g, " "),
        (_, i) => built[i].text.replace(/\n(?!●)/g, " "),
      );
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  it(
    "export to EDOPro as the game builds them",
    () => {
      const pieces = CARD_CASES.flatMap(effectsOf).flatMap((effect) =>
        LISTS.flatMap((list) => effect[list] || []),
      );
      const game = python(
        "import randomizer as r, mod_blocks as m; print(json.dumps([m.engine_piece(p,r._piece_bits) for p in data]))",
        pieces,
      );
      const wrong = different(
        pieces.map((piece) => ({ name: piece.k, piece })),
        ({ piece }) => plain(maker.edopro.engineBlock(piece)),
        (_, i) => plain(game[i]),
      );
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );
});

describe("relic blocks", () => {
  const relics = RELIC_CASES.map((one) => ({ ...one, blocks: one.relic }));
  const parts = (effect) => ({
    when: effect.when,
    if: effect.if || [],
    do: effect.do || [],
  });

  it(
    "open in the editor and save unchanged",
    () => {
      const bare = (effects) =>
        effects
          .map(parts)
          .map((effect) =>
            JSON.parse(
              JSON.stringify(effect, (key, value) =>
                key === "k" ? String(value).replace(/^c:/, "") : value,
              ),
            ),
          );
      const same = (effects) =>
        bare(effects).map((effect) =>
          plain({ ...effect, when: effect.when || { k: "always" } }),
        );
      const wrong = different(
        relics,
        (one) =>
          same(
            maker.editor.roundTrip("relic", { name: "R", blocks: one.blocks }),
          ),
        (one) => same(one.blocks),
      );
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  it(
    "read in the preview as the game writes them",
    () => {
      const built = buildRelics(RELIC_CASES);
      const wrong = different(
        relics,
        (one) => maker.editor.relicText(one.blocks),
        (_, i) => built[i].text,
      );
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );
});

describe("the editor's own blocks", () => {
  const draw = { k: "draw", n: 1 };
  const read = (kind, blocks) =>
    maker.editor.roundTrip(
      kind,
      {},
      { blocks: { languageVersion: 0, blocks } },
    );
  const effect = (acts) => [
    {
      type: "ygo_effect",
      fields: { KIND: "activated" },
      inputs: { acts: { block: acts } },
    },
  ];

  it('keeps "and if you do" between two actions, on cards and relics', () => {
    const acts = [draw, { k: "damage", n: 500, link: "if_done" }];
    const card = {
      name: "T",
      type: "Spell Card",
      race: "Normal",
      effects: [{ kind: "activated", acts }],
    };
    expect(maker.editor.roundTrip("card", card)[0].acts).toEqual(acts);
    expect(maker.studio.effectText(card.effects, card)).toBe(
      "Draw 1 card, and if you do, inflict 500 damage to your opponent.",
    );
    const blocks = [
      {
        when: { k: "standby", whose: "you" },
        do: [
          { k: "draw", n: 1 },
          { k: "c:damage", n: 500, link: "if_done" },
        ],
      },
    ];
    expect(maker.editor.roundTrip("relic", { blocks })[0].do).toMatchObject(
      blocks[0].do,
    );
  });

  it('starts "Choose 1 of these effects" with two effects, and asks for their actions', () => {
    const branch = (acts, next) => ({
      block: {
        type: "ygo_branch",
        ...(acts ? { inputs: { acts: { block: acts } } } : {}),
        ...(next ? { next } : {}),
      },
    });
    const choose = (branches) =>
      effect({
        type: "ygo_acts__choose_effect",
        inputs: { H_branches: branches },
      });
    const one = { type: "ygo_acts__draw", fields: { P_n: 1 } };
    const two = { type: "ygo_acts__draw", fields: { P_n: 2 } };
    const made = read("card", choose(branch(one, branch(two))))[0].acts[0];
    expect(made.branches).toEqual([
      { acts: [draw] },
      { acts: [{ k: "draw", n: 2 }] },
    ]);
    expect(() => read("card", choose(branch(one, branch(null))))).toThrow(
      /at least one action/,
    );
    expect(() => read("card", choose(branch(one)))).toThrow(
      /at least 2 effects/,
    );
    expect(() => read("card", effect({ type: "ygo_link" }))).toThrow(
      /needs an action below/,
    );
  });

  it("splits a big block, for a card and for a relic", () => {
    const [split] = maker.editor.splitBlocks("card", [
      { kind: "activated", acts: [{ k: "don_zaloog_choice" }] },
    ]);
    expect(split).toEqual(
      splitEffect(maker.game.modBlocks, {
        kind: "activated",
        acts: [{ k: "don_zaloog_choice" }],
      }),
    );
    expect(split.acts[0].branches).toHaveLength(2);
    const [relic] = maker.editor.splitBlocks("relic", [
      { do: [{ k: "c:cliff_choice" }] },
    ]);
    expect(relic.do[0].k).toBe("c:choose_effect");
    expect(
      maker.editor.splitBlocks("card", [{ kind: "activated", acts: [draw] }]),
    ).toBeNull();
  });

  it("splits every block into pieces the editor can open and save", () => {
    for (const [key, settings] of Object.entries(maker.game.modBlocks.splits)) {
      const whole = {
        kind: "activated",
        acts: [{ k: key, attr: "FIRE", n: 500 }],
      };
      const [split] = maker.editor.splitBlocks("card", [whole]);
      expect(JSON.stringify(split), key).not.toMatch(/"\{\w+\}"/);
      expect(settings).toBeTruthy();
      expect(
        maker.editor.roundTrip("card", { effects: [split] }).map(lists),
        key,
      ).toEqual([lists(split)]);
    }
  });

  // A few real cards name a card this game does not have; the editor says so instead of saving them.
  const opened = (card) => {
    try {
      return maker.editor.roundTrip("card", card).map(lists);
    } catch (error) {
      if (/no card is named/.test(error.message)) return null;
      throw error;
    }
  };
  it(
    "opens and saves every effect of the game's real cards unchanged",
    () => {
      const wrong = Object.entries(maker.game.recreations).filter(
        ([, card]) => {
          const back = opened({ effects: card.effects });
          return (
            back &&
            JSON.stringify(back) !== JSON.stringify(card.effects.map(lists))
          );
        },
      );
      expect(wrong.map(([id]) => id)).toEqual(RESPELLED);
    },
    TIMEOUT,
  );
});

describe("the check before a mod is saved", () => {
  const errorsAbout = (files) => {
    maker.store.project.files = {
      "mod.json": { format: 1, id: "test", name: "T", version: "1.0.0" },
      ...files,
    };
    return maker.store
      .check(maker.game)
      .filter((found) => found.level === "error")
      .map((found) => found.text);
  };

  it("accepts every relic built from the new blocks", () => {
    const add = RELIC_CASES.map((one, i) => ({
      key: `relic_${i}`,
      name: `Relic ${i}`,
      blocks: one.relic,
    }));
    expect(errorsAbout({ "relics.json": { add } })).toEqual([]);
  });

  it("refuses a card's cost that the player did not choose to pay", () => {
    const blocks = [
      {
        when: { k: "standby", whose: "you" },
        if: [{ k: "c:lp", n: 500 }],
        do: [{ k: "draw", n: 1 }],
      },
    ];
    const relic = (extra) => ({
      add: [
        {
          key: "paid",
          name: "Paid",
          blocks: [{ ...blocks[0], if: [...extra, ...blocks[0].if] }],
        },
      ],
    });
    expect(errorsAbout({ "relics.json": relic([]) }).join()).toMatch(
      /costs go with/,
    );
    expect(
      errorsAbout({ "relics.json": relic([{ k: "you_choose" }]) }),
    ).toEqual([]);
  });
});
