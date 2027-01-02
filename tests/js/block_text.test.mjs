// The newer Mod Maker blocks' card text in every language (android/web/src/cards/block-text.js): each language file has
// every sentence and word of the French one, and no text a block test writes stays in English.
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { translateLine } from "../../android/web/src/cards/random-text.js";
import { ROOT, buildCards } from "./helpers/block_duel.mjs";
import { CASES } from "./helpers/mod_block_cases.mjs";
import { CHANGED_CASES } from "./helpers/mod_block_changed_cases.mjs";

const LANGUAGES = [
  "de",
  "es",
  "fr",
  "id",
  "it",
  "ja",
  "ko",
  "pt",
  "tr",
  "zh",
  "zh-tw",
  "ar",
];
const TIMEOUT = 60000;
const read = (file) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const wordsOf = (lang) => read(`assets/data/i18n/blocks/${lang}.json`);
// What the game loads: the randomized cards' table with the block words in it (tools/i18n/build_bundles.py).
const tableOf = (lang) => ({
  ...read(`android/web/public/i18n/random/${lang}.json`),
  blocks: wordsOf(lang),
});
const slots = (text) =>
  [...new Set((text.match(/\{\w+/g) || []).sort())].join(" ");
// Marks of the language files that must never reach a player.
const LEFTOVER = /[{}[\]«»<>|¦§@]|undefined/;
// Clauses of older blocks the randomized-card tables never had, written here with a bare "monster" as their cards.
const OLD_CLAUSES = [
  "destroy all monster.",
  "choose {n1} monster you control;",
  "Target {n1} monster;",
  "Add {n1} monster from your Deck to your hand.",
];
let lines;
beforeAll(() => {
  const texts = buildCards([...CASES, ...CHANGED_CASES]).map(
    (card) => card.text,
  );
  lines = [...new Set(texts.flatMap((text) => text.split("\n")))].filter(
    (line) => /[A-Za-z]/.test(line),
  );
}, TIMEOUT);

describe.each(LANGUAGES)("%s", (lang) => {
  it("has every sentence and word, with the same slots", () => {
    const [model, words] = [wordsOf("fr"), wordsOf(lang)];
    const keys = ({ sentences, words: lists, card, frames, ends }) => [
      ...[
        sentences,
        card.nouns,
        card.words,
        card.level,
        card.stat,
        { mentions: card.mentions },
        frames,
        ends,
      ].map((list) => Object.keys(list).sort()),
      ...Object.keys(lists)
        .sort()
        .map((list) => [list, ...Object.keys(lists[list]).sort()]),
    ];
    expect(keys(words)).toEqual(keys(model));
    const wrong = Object.entries(words.sentences).filter(
      ([english, local]) => slots(english) !== slots(local),
    );
    expect(wrong).toEqual([]);
  });

  it("leaves no block's text in English", () => {
    const missing = new Set();
    const table = tableOf(lang);
    for (const line of lines) {
      const local = translateLine(
        line,
        table,
        () => undefined,
        (clause) => missing.add(clause),
      );
      expect(local ?? "", line).not.toMatch(LEFTOVER);
    }
    expect(
      [...missing].filter((clause) => !OLD_CLAUSES.includes(clause)),
    ).toEqual([]);
  });
});

it("keeps a clause the table already has as the table says it", () => {
  const table = {
    ...tableOf("fr"),
    units: { "You can draw {n1} card.": "TABLE {n1}." },
  };
  expect(translateLine("You can draw 1 card.", table)).toBe("TABLE 1.");
});

it("translates an effect to choose, which has no full stop", () => {
  const table = {
    ...tableOf("fr"),
    units: { "Draw {n1} card.": "Piochez {n1} carte." },
  };
  expect(translateLine("Draw 1 card", table)).toBe("Piochez 1 carte");
});
