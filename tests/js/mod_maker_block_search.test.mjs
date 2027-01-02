// The block editor's search (mod-maker/block-search.js): everyday words, plurals, endings and typos reach the right block.
import { beforeAll, describe, expect, it } from "vitest";
import { loadMaker } from "./helpers/maker_blocks.mjs";

let findCard, findRelic, blockSearch, searchEntry;
beforeAll(async () => {
  const { game, editor } = await loadMaker(),
    search = await import("../../mod-maker/block-search.js");
  // Opening an effect registers the block types.
  editor.roundTrip("card", { effects: [] });
  ({ blockSearch, searchEntry } = search);
  const lists = (blocks, before = "") =>
    Object.entries(blocks)
      .filter(([, rows]) => Array.isArray(rows))
      .map(([category, rows]) => ({
        category: before + category,
        blocks: rows,
      }));
  findCard = search.sectionSearch(lists(game.blocks));
  findRelic = search.sectionSearch(lists(game.relicBlocks, "relic_"));
});
// The keys of the best few blocks of the best list, and of the list after it.
const TOP = 4;
const best = (find, query) =>
  [...find(query)]
    .sort((a, b) => b.best - a.best)
    .slice(0, 2)
    .flatMap(({ blocks }) => blocks.slice(0, TOP).map((row) => row.key));

describe("The block search", () => {
  it.each([
    ["can't attack", "cannot_direct_attack"],
    ["skip draw phase", "skip_next_n_draw_phases"],
    ["draw 2 cards", "draw"],
    ["gain life", "recover"],
    ["pay life points", "lp"],
    ["burn", "damage"],
    ["deal damage", "damage"],
    ["graveyard to hand", "gy_to_hand"],
    ["search deck", "search_spell"],
    ["when sent to graveyard", "sent_gy"],
    ["when destroyed", "destroyed"],
    ["hard once per turn", "hopt"],
    ["attack twice", "gray_wing_extra_attack"],
    ["can't be targeted", "self_cannot_be_battle_target"],
    ["reorder deck", "reorder_deck_top"],
    ["coin flip", "coin"],
    ["dice", "dice_branch"],
    ["alternate win", "win"],
    ["remove from play", "banish_self_act"],
    ["Fusion Gate", "fusion_gate"],
    ["fusion either field", "fusion_summon_from"],
    ["delay", "do_later"],
    ["after 2 turns", "do_later"],
    ["monster as continuous spell", "place_as_spell"],
    ["total level", "total_stat"],
    ["equip banish battle", "equip_battle_banish"],
    ["fusion opponent monsters", "fusion_summon_from"],
  ])("finds %s", (query, key) => {
    expect(best(findCard, query)).toContain(key);
  });

  it("finds a relic's blocks", () => {
    expect(best(findRelic, "gain life")).toContain("gain_lp");
    expect(best(findRelic, "when shop opens").length).toBeGreaterThan(0);
  });

  it("forgives a typo, and only when nothing fits as typed", () => {
    expect(best(findCard, "destory monster")).toEqual(
      expect.arrayContaining([expect.stringContaining("destroy")]),
    );
    const near = [{ name: "a draw" }, { name: "a drew" }].map(searchEntry);
    expect(blockSearch("draw", near).score(near[1])).toBe(0);
  });

  it("shows the closest blocks when none has every word", () => {
    expect(findCard("shuffle zebra deck").partial).toBe(true);
    expect(findCard("xyzzy").every((list) => !list.blocks.length)).toBe(true);
  });
});

describe("An older block", () => {
  const made = (type) =>
    new globalThis.Blockly.Workspace().newBlock(`ygo_${type}`);

  it("says what an empty box asks for, and saves it empty", () => {
    const box = made("acts__stat_mod_all").getField("P_filter");
    box.setValue("");
    expect(box.getText()).toBe("which cards");
    expect(box.getValue()).toBe("");
  });

  it("names its numbers by what they are", () => {
    const words = made("acts__move_target").toString();
    expect(words).toContain("how many");
    expect(words).not.toMatch(/\[verb\]|cards in words/);
  });
});
