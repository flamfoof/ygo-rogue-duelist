// Run card and Run History of a three- or four-player Tag run: every teammate is named and drawn; two players as before.
import { expect, it } from "vitest";
import {
  runCardData,
  runCardName,
} from "../../android/web/src/campaign/run-card.js";
import { runRowMarkup } from "../../android/web/src/campaign/run-history.js";

const content = {
  characters: {
    0: { name: "Yami Yugi", sprite: "yugi.png" },
    1: { name: "Seto Kaiba", sprite: "kaiba.png" },
    2: { name: "Joey Wheeler", sprite: "joey.png" },
    3: { name: "Mai Valentine", sprite: "mai.png" },
  },
  artifacts: {},
  artifactInfo: {},
};
const trio = {
  character: 0,
  stage: "gameover",
  history_mode: "tag",
  history_partner: 1,
  history_partners: [1, 2],
  selected: [],
};
const duo = { ...trio, history_partners: undefined };
const card = (run) =>
  runCardData(run, {
    content,
    character: content.characters[0],
    card: () => null,
    cardImage: () => null,
    relicImage: () => null,
  });

it("names both teammates on the run card and its file", () => {
  expect(card(trio).tag.mates.map((mate) => mate.name)).toEqual([
    "Seto Kaiba",
    "Joey Wheeler",
  ]);
  expect(card(trio).label).toContain(
    "Yami Yugi, Seto Kaiba and Joey Wheeler lost the Tag run",
  );
  expect(runCardName(trio, content)).toBe(
    "YGO Rogue Duelist - Yami Yugi, Seto Kaiba and Joey Wheeler - Tag Loss",
  );
});

it("names all three teammates of a team of four", () => {
  const quad = { ...trio, history_partners: [1, 2, 3] };
  expect(card(quad).tag.mates).toHaveLength(3);
  expect(runCardName(quad, content)).toBe(
    "YGO Rogue Duelist - Yami Yugi, Seto Kaiba, Joey Wheeler and Mai Valentine - Tag Loss",
  );
});

it("keeps a two-player card as it was", () => {
  expect(card(duo).tag.mates).toEqual([
    { name: "Seto Kaiba", portrait: "assets/kaiba.png" },
  ]);
  expect(card(duo).label).toContain(
    "Yami Yugi and Seto Kaiba lost the Tag run",
  );
  expect(runCardName(duo, content)).toBe(
    "YGO Rogue Duelist - Yami Yugi and Seto Kaiba - Tag Loss",
  );
});

it("names both teammates in the history row", () => {
  const row = { character: 0, mode: "tag", partner: 1, result: "lost" };
  expect(runRowMarkup({ ...row, partners: [1, 2] }, 0, content)).toContain(
    "<span>Tag with Seto Kaiba and Joey Wheeler</span>",
  );
  expect(runRowMarkup(row, 0, content)).toContain(
    "<span>Tag with Seto Kaiba</span>",
  );
});
