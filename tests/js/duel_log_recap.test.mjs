// The duel log as a recap: the whole duel is kept, and in a three-player duel every row names and colors the player
// who acted, with everything before the reader's last turn folded away.
import { describe, expect, it } from "vitest";
import { duelLogMarkup } from "../../android/web/src/duel/duel-log-ui.js";
import { lineKind } from "../../android/web/src/engine/log-lines.js";
import { OnslaughtView } from "../../android/web/src/onslaught/onslaught-view.js";

const CARDS = [{ id: 46986414, name: "Dark Magician" }];
const YUGI = 0;
const JOEY = 2;
// By game seat; the numbers are the players' places in the room.
const TABLE = {
  logPlayers: [
    { name: "Yugi", number: 2 },
    { name: "Kaiba", number: 1 },
    { name: "Joey", number: 3 },
  ],
  // Turn 4 is still being played.
  lifePointHistory: [
    [8000, 8000, 8000],
    [8000, 8000, 8000],
    [8000, 8000, 8400],
    [7500, 8000, 8400],
  ],
  lifePoints: [7500, 7900, 8400],
};
// Newest first, as the engine keeps it.
const LOGS = [
  "Joey activates Dark Magician.",
  "Turn 4 · Joey vs Yugi",
  "Yugi loses 500 LP · Dark Magician attacks directly",
  "Turn 3 · Kaiba vs Yugi",
  "Joey recovers 400 LP.",
  "Turn 2 · Joey vs Kaiba",
  "Yugi Normal Summons Dark Magician.",
  "Turn 1 · Yugi vs Kaiba",
];
const recap = (seat, logs = LOGS) =>
  duelLogMarkup(logs, CARDS, null, [], { ...TABLE, seat });
const recentPart = (html) => html.split("Earlier in this duel")[0];

// A view with the parts that name log lines, on a board where `sides` play.
function viewWith(names, sides = [0, 1]) {
  const view = Object.create(OnslaughtView.prototype);
  view.cards = new Map();
  view.logs = [];
  view.logCodes = [];
  view.shownSides = sides;
  view.logPlayers = names.map((name, seat) => ({ name, number: seat + 1 }));
  return view;
}

describe("the recap of a three-player duel", () => {
  it("colors each row by the player who acted", () => {
    const html = recap(YUGI);
    expect(html).toMatch(/log-action log-p3"[^>]*>.*Joey activates/);
    expect(html).toMatch(/log-event log-p3"[^>]*>Joey recovers/);
    expect(html).toMatch(/log-p2"[^>]*>.*Yugi Normal Summons/);
  });

  it("does not take a nickname for the card of that name", () => {
    const logPlayers = [{ name: "Dark Magician", number: 1 }];
    const log = (line) =>
      duelLogMarkup([line], CARDS, null, [], { ...TABLE, logPlayers, seat: 0 });
    expect(log("Dark Magician recovers 400 LP.")).not.toContain("data-cards");
    expect(log("Dark Magician activates Dark Magician.")).toContain(
      `data-cards="${CARDS[0].id}"`,
    );
  });

  it("colors lost LP by the player whose attack it was", () => {
    expect(recap(YUGI)).toMatch(/log-loss log-p1"[^>]*>.*Yugi loses 500 LP/);
  });

  it("opens on what happened since the reader's last turn", () => {
    const recent = recentPart(recap(YUGI));
    expect(recent).toContain("Since your last turn");
    expect(recent).toContain("Turn 2 ·");
    expect(recent).toContain("Turn 4 ·");
    expect(recent).not.toContain("Turn 1 ·");
    expect(recap(YUGI)).toContain("Turn 1 ·");
  });

  it("counts from the turn before the one being played", () => {
    // Turn 4 is Joey's own and still going; turn 2 was their last one.
    const recent = recentPart(recap(JOEY));
    expect(recent).toContain("Turn 3 ·");
    expect(recent).not.toContain("Turn 2 ·");
  });

  it("shows everything to a player who had no turn yet", () => {
    const html = recap(JOEY, LOGS.slice(-2));
    expect(html).not.toContain("Earlier in this duel");
    expect(html).toContain("Turn 1 ·");
  });

  it("folds earlier turns and keeps recent ones open", () => {
    const [recent, earlier] = recap(YUGI).split("Earlier in this duel");
    expect(recent.match(/<details class="log-fold" open>/g)).toHaveLength(3);
    expect(earlier).toContain('<details class="log-fold"><summary>');
  });

  it("shows everyone's LP after each turn and what changed in it", () => {
    const text = recap(YUGI)
      .replace(/<[^>]+>/g, " ")
      .replace(/ +/g, " ");
    expect(text).toContain(
      "Turn 4 · Joey vs Yugi Yugi 7500 Kaiba 7900 (-100) Joey 8400",
    );
    expect(text).toContain(
      "Turn 3 · Kaiba vs Yugi Yugi 7500 (-500) Kaiba 8000 Joey 8400",
    );
    expect(text).toContain("Joey 8400 (+400)");
  });

  it("offers a filter for each kind of line and each player", () => {
    const values = [...recap(YUGI).matchAll(/type="radio"[^>]*value="(\w+)"/g)];
    expect(values.map(([, value]) => value)).toEqual(
      "all effect attack life summon p2 p1 p3".split(" "),
    );
  });

  it("does not mistake a player for one whose name starts the same", () => {
    const twins = {
      ...TABLE,
      logPlayers: [
        { name: "Yugi", number: 1 },
        { name: "Yugi (P2)", number: 2 },
      ],
      seat: 0,
    };
    const html = duelLogMarkup(
      ["Yugi (P2) recovers 400 LP."],
      CARDS,
      null,
      [],
      twins,
    );
    expect(html).toContain("log-p2");
  });
});

describe("the lines a three-player duel writes", () => {
  it("name both players of a turn, whoever they are on that turn", () => {
    const view = viewWith(["Yugi", "Kaiba", "Joey"], [2, 0]);
    view.addLog("Turn 5 · Your turn");
    view.addLog("Turn 6 · Opponent’s turn");
    view.addLog("You recover 400 LP.");
    expect(view.logs).toEqual([
      "Joey recovers 400 LP.",
      "Turn 6 · Yugi vs Joey",
      "Turn 5 · Joey vs Yugi",
    ]);
  });

  it("tell only the player who looked at Deck cards what they were", () => {
    const view = viewWith(["Yugi", "Kaiba", "Joey"], [2, 0]);
    view.addLog("You · Looked at Dark Magician");
    expect(view.logsFor(2)).toEqual(["Joey · Looked at Dark Magician"]);
    for (const reader of [0, 1, null])
      expect(view.logsFor(reader)).toEqual(["Joey · Looked at cards"]);
  });
});

describe("two-player logs", () => {
  it("stay as they were: no folded part and no player colors", () => {
    const html = duelLogMarkup(
      ["You recover 400 LP.", "Turn 1 · Your turn"],
      CARDS,
    );
    expect(html).toContain("log-you");
    expect(html).not.toMatch(/log-p\d|log-life|log-since/);
  });
});

describe("what a line is about", () => {
  it.each([
    ["You activate Special Summon attacks with.", "effect"],
    ["Joey · Coin toss: Heads", "effect"],
    ["You Normal Summon Kuriboh.", "summon"],
    ["Opponent Special Summons a monster.", "summon"],
    ["Opponent attacks directly with Kuriboh.", "attack"],
    ["You attack Kuriboh with Sangan.", "attack"],
    ["You · Kuriboh destroyed by battle", "attack"],
    ["Yugi loses 500 LP · Ookazi", "life"],
    ["You pay 1000 LP.", "life"],
    ["Kaiba recovers 400 LP.", "life"],
  ])("%s", (line, kind) => expect(lineKind(line)).toBe(kind));
});
