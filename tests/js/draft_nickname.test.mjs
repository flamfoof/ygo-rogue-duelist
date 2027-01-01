// Draft Duels nicknames (user, 2026-12-30) and the starter relic on Draft's character select.
import { beforeEach, expect, it, vi } from "vitest";

const saved = new Map();
vi.stubGlobal("localStorage", {
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, String(value)),
  removeItem: (key) => saved.delete(key),
});
const { draftName, nicknameField, playerLabel, saveNickname } =
  await import("../../android/web/src/draft/draft-nickname.js");
const { draftCharacterSelect } =
  await import("../../android/web/src/draft/draft-character-select.js");
const { activeTagCharacters } =
  await import("../../android/web/src/cosmetics/ui-art.js");

const yugi = { name: "Yami Yugi", sprite: "y.png", cards: [], pack: "P" };
const kaiba = { name: "Seto Kaiba", sprite: "k.png", cards: [], pack: "P" };
const content = {
  characters: { 0: yugi, 1: kaiba },
  playable: [0, 1],
  cards: [],
  packs: [],
  artifacts: { stone: ["Stone Tablet", 80, "Draw 1 card."] },
  artifactInfo: { stone: {} },
};

beforeEach(() => saved.clear());

it("uses the character's name while the box is empty", () => {
  expect(draftName(yugi)).toBe("Yami Yugi");
  saveNickname("   ");
  expect(draftName(yugi)).toBe("Yami Yugi");
});

it("uses the nickname, without markup and at most 20 characters", () => {
  saveNickname("  Big <b> Boy ");
  expect(draftName(yugi)).toBe("Big b Boy");
  saveNickname("x".repeat(50));
  expect(draftName(yugi)).toHaveLength(20);
});

it("falls back to the character for a slur", () => {
  saveNickname("sieg heil");
  expect(draftName(yugi)).toBe("Yami Yugi");
});

it("escapes the nickname in the text box", () => {
  saveNickname('" onfocus="x');
  expect(nicknameField()).toContain("&quot; onfocus=&quot;x");
});

it("names a player by nickname, or by character when they sent none", () => {
  expect(playerLabel({ name: "Nori", character: 1 }, content)).toBe("Nori");
  expect(playerLabel({ character: 1 }, content)).toBe("Seto Kaiba");
});

it("keeps the duelist's portrait in a duel under a nickname", () => {
  const tag = {
    activeSeats: [0, 0],
    names: [["Nori"], ["Yami Yugi"]],
    faces: [[1], [0]],
  };
  const [own, opponent] = activeTagCharacters(content, {}, tag);
  expect(own).toMatchObject({ sprite: "k.png", playerName: "Nori" });
  expect(opponent.sprite).toBe("y.png");
});

it("shows the box above the buttons and the starter relic", () => {
  const html = draftCharacterSelect(
    content,
    0,
    () => "",
    {},
    { starter: "stone" },
  );
  expect(html.indexOf("draft-nickname")).toBeLessThan(
    html.indexOf("Quick Match</button>"),
  );
  expect(html).toContain("Stone Tablet");
  const random = draftCharacterSelect(
    content,
    0,
    () => "",
    {},
    { starter: "random" },
  );
  expect(random).toContain("Random starter relic");
  expect(draftCharacterSelect(content, 0, () => "")).not.toContain(
    "starting-relic",
  );
});
