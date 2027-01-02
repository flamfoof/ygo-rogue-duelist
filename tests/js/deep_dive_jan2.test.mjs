// The 150K Christmas poll's results (user, 2027-01-02): the votes file, the Deep Dive answers and depths, the spelling
// help, and what the results page says about an answer.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, test, vi } from "vitest";

const read = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const votes = read("../../android/web/public/survey-150k-votes.json");
const content = read("../../android/web/public/content.json");
const german = read("../../android/web/public/i18n/de.json").ui;
const DIVES = Object.keys(votes.questions).filter(
  (key) => votes.questions[key].unpicked,
);
let data, match, depthOf, board;

beforeAll(async () => {
  vi.stubGlobal("document", {
    addEventListener() {},
    querySelector: () => null,
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("fetch", async () => Response.json(votes));
  const poll = await import("../../android/web/src/survey/survey-150k.js");
  poll.initSurvey150k(() => {}, content);
  data = await import("../../android/web/src/survey/survey-150k-data.js");
  match = await import("../../android/web/src/survey/deep-dive-match.js");
  board = await import("../../android/web/src/survey/survey-150k-board.js");
  ({ depthOf } = await import("../../android/web/src/survey/deep-dive.js"));
  await data.loadVotes();
});

describe("votes", () => {
  test("hold totals only", () => {
    expect(Object.keys(votes)).toEqual(["players", "questions", "places"]);
    expect(votes.questions.relic_name).toBeUndefined();
    expect(DIVES).toHaveLength(7);
  });
  test("every answer on the podiums has a picture", () => {
    for (const [question, { counts }] of Object.entries(votes.questions))
      for (const [name] of counts.slice(0, 27))
        expect(
          data.answerPicture(question, name),
          `${question}: ${name}`,
        ).toContain("<img");
  });
});

describe("dives", () => {
  test("leave out relics added while the poll ran", () => {
    const names = data
      .diveAnswers(content, "fav_shadow_relic")
      .map(({ name }) => name);
    expect(votes.questions.fav_shadow_relic.late).toContain("Spin to Win");
    expect(names).not.toContain("Spin to Win");
    expect(names).toContain("Pot of Biblical Greed");
  });
  test("go deeper for fewer votes", () => {
    expect(depthOf(1000, 1000, 0)).toBe(100);
    expect(depthOf(0, 1000, 0)).toBe(1000);
    expect(depthOf(10, 1000, 0)).toBeGreaterThan(depthOf(100, 1000, 0));
  });
});

describe("spelling help", () => {
  const find = (question, text, translate = (name) => name) =>
    match.findAnswer(text, data.diveAnswers(content, question), translate);
  test("accepts every exact name, in English and the game's language", () => {
    const translate = (name) => german[name] || name;
    for (const question of DIVES)
      for (const answer of data.diveAnswers(content, question))
        expect(
          find(question, translate(answer.name), translate)?.corrected,
          answer.name,
        ).toBe(false);
  });
  test("fixes a typo and says so", () => {
    const found = find("fav_character", "rebeca hopkins");
    expect(found.answer.name).toBe("Rebecca Hawkins");
    expect(found.corrected).toBe(true);
  });
  test("reads a vague answer as the best known one", () => {
    expect(find("fav_character", "kaiba").answer.name).toBe("Seto Kaiba");
  });
  test("knows packs by their code and refuses nonsense", () => {
    expect(find("fav_pack", "lob").answer.name).toBe(
      "Legend of Blue Eyes White Dragon",
    );
    expect(find("fav_character", "qqqqqq")).toBeNull();
  });
});

describe("results page", () => {
  test("says what relics and curses do, and keeps the curses' colours", () => {
    expect(data.answerEffect(content, "fav_curse", "Time Limit")).toContain(
      "Final Countdown",
    );
    expect(data.answerPicture("fav_curse", "Time Limit")).toContain(
      "curse-tint curse-time_limit",
    );
    expect(data.answerEffect(content, "fav_sleeve", "Yami Yugi")).toBe("");
  });
  test("shows the player's depth only after a dive", () => {
    expect(board.resultsMarkup(votes, content, 4713)).toContain("Back to my");
    const skipped = board.resultsMarkup(votes, content, null);
    expect(skipped).not.toContain("Back to my");
    expect(skipped).toContain("Favourite curse");
  });
});
