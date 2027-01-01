// The Mod Maker's block editor and preview without a page: Blockly headless, game-data.json as the Maker loads it.
// Used by mod_maker_blocks.test.mjs and mod_maker_blocks.test.mjs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT } from "./block_duel.mjs";

globalThis.window ??= globalThis;
// Some of the Maker's files listen to the page as they load; there is none here.
globalThis.addEventListener ??= () => {};
globalThis.document ??= {
  addEventListener() {},
  querySelector: () => null,
  body: {},
};
const memory = new Map();
globalThis.localStorage ??= {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};
globalThis.Blockly = createRequire(import.meta.url)(
  path.join(ROOT, "mod-maker/vendor/blockly/blockly_compressed.js"),
);

// {game, store, editor, studio, edopro, text, families}: the Maker's modules with the game's data in them.
export async function loadMaker() {
  const game = JSON.parse(
    fs.readFileSync(path.join(ROOT, "mod-maker/data/game-data.json"), "utf8"),
  );
  const familyList = JSON.parse(
    fs.readFileSync(
      path.join(ROOT, "mod-maker/data/block-families.json"),
      "utf8",
    ),
  );
  const store = await import("../../../mod-maker/store.js");
  store.project.files = {
    "mod.json": { format: 1, id: "t", name: "T", version: "1.0.0" },
  };
  store.project.text = {};
  store.project.assets = {};
  const schemas = await import("../../../mod-maker/schemas.js");
  schemas.setGame(game);
  const [editor, studio, edopro, text, families] = await Promise.all([
    import("../../../mod-maker/blocks-editor.js"),
    import("../../../mod-maker/card-studio.js"),
    import("../../../mod-maker/edopro.js"),
    import("../../../mod-maker/mod-block-text.js"),
    import("../../../mod-maker/block-families.js"),
  ]);
  editor.setupBlocks(game, familyList);
  return { game, store, editor, studio, edopro, text, families };
}
