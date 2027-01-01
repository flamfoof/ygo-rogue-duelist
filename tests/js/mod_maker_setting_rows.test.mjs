// The settings of an effect block stand in rows by what they are about (mod-maker/mod-block-fields.js).
import { expect, it } from "vitest";

// the Mod Maker's forms remember their closed folders in the browser
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { addSettingRows } = await import("../../mod-maker/mod-block-fields.js");

const setting = (label, name) => ({ label, field: { name } });
const cards = {
  label: "cards",
  field: { type: "field_which_cards", name: "SEL" },
};
const lines = (def) =>
  Object.keys(def)
    .filter((key) => key.startsWith("message"))
    .map((key) => def[key]);
const block = () => ({ message0: "Change ATK", args0: [] });

it("puts cards, places, changes and durations on rows of their own", () => {
  const def = addSettingRows(block(), [
    cards,
    setting("how long", "P_duration"),
    setting("where", "P_zone"),
    setting("amount", "P_n"),
    setting("whose", "P_side"),
    setting("how many", "P_count"),
  ]);
  expect(lines(def)).toEqual([
    "Change ATK",
    "cards %1 · how many %2",
    "whose %1 · where %2",
    "amount %1",
    "how long %1",
  ]);
});

it("keeps one or two settings beside the block's name", () => {
  const def = addSettingRows(block(), [
    setting("whose", "P_side"),
    setting("amount", "P_n"),
  ]);
  expect(lines(def)).toEqual(["Change ATK · whose %1 · amount %2"]);
});
