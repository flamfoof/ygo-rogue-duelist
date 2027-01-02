// The Mod Maker's merged blocks (block-families.js): every effect block can still be reached from the one block its
// family shows, and saves exactly what it saved as a block of its own. Loose blocks are found and put in an Effect block.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { loadMaker } from "./helpers/maker_blocks.mjs";
import {
  familyEntries,
  familyOf,
  offerBlocks,
  replaceBlock,
  smallParts,
  useMenus,
} from "../../mod-maker/block-families.js";
import { looseBlocks, wrapLooseBlocks } from "../../mod-maker/loose-blocks.js";

const TIMEOUT = 120000;
const MOST_BLOCKS = 130;
// Where a block of each category goes: [editor, Effect block, slot].
const SLOTS = {
  acts: ["card", "ygo_effect", "acts"],
  conds: ["card", "ygo_effect", "conds"],
  costs: ["card", "ygo_effect", "costs"],
  limits: ["card", "ygo_effect", "limits"],
  relic_when: ["relic", "ygo_relic_effect", "when"],
  relic_if: ["relic", "ygo_relic_effect", "if"],
  relic_do: ["relic", "ygo_relic_effect", "do"],
};
// The card kinds of the randomizer's "fits" lists (blocks-editor.js SLOTS_BY_TYPE).
const CARD_KINDS =
  "s_normal s_quick s_cont s_equip s_field s_ritual t_normal t_cont t_counter m_main m_fusion m_ritual".split(
    " ",
  );
const data = JSON.parse(
  readFileSync("mod-maker/data/block-families.json", "utf8"),
);
const game = JSON.parse(readFileSync("mod-maker/data/game-data.json", "utf8"));
const rowsOf = (category) =>
  category.startsWith("relic_")
    ? game.relicBlocks[category.slice("relic_".length)]
    : game.blocks[category];
const keysOf = (family) => Object.values(family.menus).flat();

let maker, blockly;
beforeAll(async () => {
  maker = await loadMaker();
  blockly = globalThis.Blockly;
  maker.editor.roundTrip("card", { effects: [] });
}, TIMEOUT);

// An Effect block with one block in its slot; returns that block.
function open(workspace, category, entry) {
  const [, type, slot] = SLOTS[category];
  const effect = blockly.serialization.blocks.append(
    { type, inputs: { [slot]: { block: entry } } },
    workspace,
  );
  return effect.getInputTargetBlock(slot);
}
const saved = (category, workspace) =>
  JSON.stringify(maker.editor.readWorkspace(SLOTS[category][0], workspace));
const plainEntry = (category, key) => {
  const { type, fields, inputs } = maker.editor.blockEntry(
    category,
    rowsOf(category).find((row) => row.key === key),
  );
  return { type, fields, inputs };
};

describe("block families", () => {
  it("hold every block exactly once", () => {
    for (const category of Object.keys(SLOTS)) {
      const placed = [
        ...data.families[category].flatMap(keysOf),
        ...data.alone[category],
      ];
      expect(placed.toSorted()).toEqual(
        rowsOf(category)
          .map((row) => row.key)
          .toSorted(),
      );
    }
  });

  it("offer an older choice only to the mod that has it", () => {
    const laterBlock = (when) => ({
      type: "ygo_acts__do_later",
      fields: { P_when: when },
      inputs: { H_acts: { block: plainEntry("acts", "draw") } },
    });
    const menu = (workspace, when) =>
      open(workspace, "acts", laterBlock(when)).getField("P_when");
    const values = (field) => field.getOptions(false).map(([, id]) => id);
    const workspace = new blockly.Workspace();
    const old = menu(workspace, "your_standby");
    expect(old.getValue()).toBe("your_standby");
    expect(saved("acts", workspace)).toContain('"when":"your_standby"');
    expect(values(old)).toContain("your_standby");
    expect(old.getText()).toContain("old timing");
    old.setValue("your_next_standby");
    expect(saved("acts", workspace)).toContain('"when":"your_next_standby"');
    expect(values(old)).not.toContain("your_standby");
    const fresh = menu(new blockly.Workspace(), "end_phase");
    expect(values(fresh)).not.toContain("your_standby");
    expect(values(fresh)).toContain("your_next_standby");
  });

  it("leave a short list", () => {
    const shown = Object.keys(SLOTS).flatMap((category) =>
      familyEntries(category, rowsOf(category), (row) => row).filter(
        (entry) => entry.key,
      ),
    );
    expect(shown.length).toBeLessThan(MOST_BLOCKS);
  });

  it("never name two choices of a menu the same", () => {
    const twice = [];
    for (const category of Object.keys(SLOTS))
      for (const family of data.families[category])
        for (const [group, keys] of Object.entries(family.menus)) {
          const names = keys.map((key) =>
            maker.families.choiceText(category, key),
          );
          names.forEach((name, i) => {
            if (!name || names.indexOf(name) !== i)
              twice.push(`${family.id} / ${group}: ${name}`);
          });
        }
    expect(twice).toEqual([]);
  });

  it.each(Object.keys(SLOTS))(
    "reach every %s block, which saves as before",
    (category) => {
      const wrong = [];
      for (const family of data.families[category]) {
        const start = family.start || keysOf(family)[0];
        for (const key of keysOf(family)) {
          const alone = new blockly.Workspace(),
            merged = new blockly.Workspace();
          open(alone, category, plainEntry(category, key));
          const block = open(merged, category, plainEntry(category, start));
          replaceBlock(blockly, block, key, plainEntry);
          let before, after;
          try {
            before = saved(category, alone);
          } catch (error) {
            before = error.message;
          }
          try {
            after = saved(category, merged);
          } catch (error) {
            after = error.message;
          }
          // A block that holds others says it needs them, by its name.
          const named = [
            key,
            rowsOf(category).find((row) => row.key === key).label,
          ];
          if (before !== after || !named.some((name) => before.includes(name)))
            wrong.push({ key, before, after });
          alone.dispose();
          merged.dispose();
        }
      }
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  // Each kind of card offers its own blocks, so a family's first block and its menus differ from kind to kind.
  it.each(CARD_KINDS)(
    "offer a %s card every block that fits it, and no other",
    (kind) => {
      for (const category of ["conds", "costs", "acts", "limits"]) {
        const rows = rowsOf(category).filter(
            (row) => !row.fits?.length || row.fits.includes(kind),
          ),
          reached = [];
        for (const { key } of familyEntries(category, rows, (row) => row)) {
          if (!key) continue;
          const family = familyOf(category, key);
          if (!family) {
            reached.push(key);
            continue;
          }
          const workspace = new blockly.Workspace();
          offerBlocks(
            workspace,
            category,
            rows.map((row) => row.key),
          );
          const options = (block, menu) =>
            block
              .getField(menu)
              .getOptions(false)
              .map(([, value]) => value);
          const first = open(workspace, category, plainEntry(category, key)),
            groups = first.getField("FAMILY_GROUP")
              ? options(first, "FAMILY_GROUP")
              : Object.keys(family.menus);
          for (const group of groups) {
            const start = family.menus[group].find((each) =>
              rows.some((row) => row.key === each),
            );
            const block = blockly.serialization.blocks.append(
              plainEntry(category, start),
              workspace,
            );
            reached.push(...options(block, "FAMILY_CHOICE"));
          }
          workspace.dispose();
        }
        expect(reached.toSorted()).toEqual(
          rows.map((row) => row.key).toSorted(),
        );
      }
    },
    TIMEOUT,
  );

  it("keep the blocks around it and the settings you changed", () => {
    const workspace = new blockly.Workspace();
    const first = open(workspace, "acts", {
      ...plainEntry("acts", "damage"),
      next: { block: plainEntry("acts", "draw") },
    });
    first.setFieldValue("700", "P_n");
    replaceBlock(blockly, first, "damage_self", plainEntry);
    const [effect] = maker.editor.readWorkspace("card", workspace);
    expect(effect.acts.map((act) => act.k)).toEqual(["damage_self", "draw"]);
    expect(effect.acts[0].n).toBe(700);
    workspace.dispose();
  });

  // Brogrammist (Discord, Dec 30): "a relic that lets you Tribute a WATER monster to discard a specific card". Built
  // from the blocks the lists show; mod_block_relic_cases.mjs plays the same relic.
  it("build the WATER Tribute relic", () => {
    const workspace = new blockly.Workspace();
    const effect = blockly.serialization.blocks.append(
      {
        type: "ygo_relic_effect",
        inputs: {
          when: {
            block: { type: "ygo_relic_when__main_phase" },
          },
          if: {
            block: {
              type: "ygo_relic_if__you_choose",
              next: { block: plainEntry("costs", "tribute_sel") },
            },
          },
          do: { block: plainEntry("acts", "discard_opp_n") },
        },
      },
      workspace,
    );
    const cost = effect.getInputTargetBlock("if").getNextBlock();
    // The "more about the cards" window writes both: the choice and its words.
    cost.setFieldValue('{"attr":"WATER"}', "SEL");
    cost.setFieldValue("WATER monster", "P_filter");
    replaceBlock(
      blockly,
      effect.getInputTargetBlock("do"),
      "discard_from_opp_hand",
      plainEntry,
    );
    const [relic] = maker.editor.readWorkspace("relic", workspace);
    expect(relic.if.map((block) => block.k)).toEqual([
      "you_choose",
      "c:tribute_sel",
    ]);
    expect(relic.if[1].attr).toBe("WATER");
    expect(relic.do.map((block) => block.k)).toEqual([
      "c:discard_from_opp_hand",
    ]);
    expect(maker.editor.relicText([relic])).toMatch(
      /Tribute 1 .*WATER.*discard 1 card from it/,
    );
    workspace.dispose();
  });

  it("know a block of a mod made before", () => {
    expect(familyOf("acts", "destroy_target_opp").label).toBe("Destroy");
  });
});

describe("small blocks", () => {
  const smallRows = (category) =>
    smallParts(category, rowsOf(category)).flatMap((part) =>
      part.groups.flatMap((group) => group.rows),
    );
  const keys = (rows) => rows.map((row) => row.key).toSorted();

  it.each(Object.keys(SLOTS))(
    "list every %s block once, but the ready-made ones",
    (category) => {
      const ready = data.families[category]
        .filter((family) => family.ready)
        .flatMap(keysOf);
      expect(keys(smallRows(category))).toEqual(
        keys(rowsOf(category).filter((row) => !ready.includes(row.key))),
      );
    },
  );

  it("all come up in a search, the ready-made ones too", () => {
    const found = familyEntries("acts", rowsOf("acts"), (row) => row, {
      searching: true,
      small: true,
    });
    expect(keys(found)).toEqual(keys(rowsOf("acts")));
  });

  it(
    "have no menus, and save what the blocks with menus save",
    () => {
      const [menus, small] = [new blockly.Workspace(), new blockly.Workspace()];
      useMenus(small, false);
      const wrong = [];
      for (const category of Object.keys(SLOTS))
        for (const { key } of smallRows(category)) {
          const block = open(small, category, plainEntry(category, key));
          open(menus, category, plainEntry(category, key));
          if (block.getField("FAMILY_CHOICE")) wrong.push(key);
          const read = (workspace) => {
            try {
              return saved(category, workspace);
            } catch (error) {
              return error.message; // an empty slot
            }
          };
          if (read(small) !== read(menus)) wrong.push(key);
          small.clear();
          menus.clear();
        }
      expect(wrong).toEqual([]);
    },
    TIMEOUT,
  );

  it("turn into blocks with menus and back with the same ids", () => {
    const workspace = new blockly.Workspace(),
      { workspaces } = blockly.serialization;
    open(workspace, "acts", plainEntry("acts", "damage"));
    const before = workspaces.save(workspace);
    for (const menus of [false, true]) {
      const state = workspaces.save(workspace);
      useMenus(workspace, menus);
      workspaces.load(state, workspace);
      expect(workspaces.save(workspace)).toEqual(before);
      const [effect] = workspace.getTopBlocks();
      expect(
        Boolean(effect.getInputTargetBlock("acts").getField("FAMILY_CHOICE")),
      ).toBe(menus);
    }
    workspace.dispose();
  });
});

describe("blocks outside an Effect block", () => {
  it("are found, and go into a new one by their kind", () => {
    const workspace = new blockly.Workspace();
    for (const [category, key] of [
      ["acts", "draw"],
      ["costs", "lp"],
      ["acts", "damage"],
    ])
      blockly.serialization.blocks.append(plainEntry(category, key), workspace);
    expect(looseBlocks(workspace)).toHaveLength(3);
    wrapLooseBlocks(blockly, workspace, "card");
    expect(looseBlocks(workspace)).toHaveLength(0);
    const [effect] = maker.editor.readWorkspace("card", workspace);
    expect(effect.acts.map((act) => act.k).toSorted()).toEqual([
      "damage",
      "draw",
    ]);
    expect(effect.costs.map((cost) => cost.k)).toEqual(["lp"]);
    workspace.dispose();
  });
});
