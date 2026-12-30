// Online lobbies (user, 2026-12-25, UI ideas 51.2, 55.2 and 56.1): Tag's Host window with the settings that only a host
// needs, the room code field that joins by itself, and Quick Match as the Draft lobby's main button.
import { describe, expect, it, vi } from "vitest";

globalThis.localStorage ??= {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};
const src = "../../android/web/src/";
const { cleanCode, codeField, codeInText, isCode } = await import(
  src + "multiplayer/code-field.js"
);
const { choiceToLevel, firstHostSlot, levelChoiceOf, tagHostMarkup } =
  await import(src + "multiplayer/tag-host.js");
const { QuickMatch } = await import(src + "multiplayer/quick-match.js");
const { draftCharacterSelect } = await import(
  src + "draft/draft-character-select.js"
);

describe("the room code field", () => {
  it("keeps only letters and digits a code can have, in capitals", () => {
    expect(cleanCode("k7-q z9xx")).toBe("K7QZ9");
    expect(cleanCode("a01b")).toBe("AB");
    expect(isCode("K7QZ9")).toBe(true);
    expect(isCode("K7Q")).toBe(false);
  });
  it("finds the code in a copied message", () => {
    expect(codeInText(" k7qz9 ")).toBe("K7QZ9");
    expect(codeInText("hello there, room code: W4KQP please")).toBe("W4KQP");
    expect(codeInText("Come and join KQPWH today!")).toBe("KQPWH");
    expect(codeInText("join w4kqp")).toBe("W4KQP");
  });
  it("does not take an ordinary word for a code when there are several", () => {
    expect(codeInText("hello again there")).toBe("");
    expect(codeInText("")).toBe("");
  });
  it("shows the typed letters in five boxes and marks the next one", () => {
    const html = codeField({ id: "tag-code", value: "k7q" }),
      boxes = [...html.matchAll(/<b class="([^"]*)"[^>]*>(.?)<\/b>/g)];
    expect(html).toContain('id="tag-code"');
    expect(boxes.map((box) => box[2]).join("")).toBe("K7Q");
    expect(boxes).toHaveLength(5);
    expect(boxes.findIndex((box) => box[1].includes("current"))).toBe(3);
  });
});

describe("Tag's Host window", () => {
  const content = {
    characters: {
      1: { name: "Seto Kaiba", sprite: "k.png" },
      2: { name: "Joey", sprite: "j.png" },
    },
  };
  const run = {
      characters: [1, 2],
      challenge_level: 2,
      round: 4,
      loop: 0,
      last_played_at: 1766572200,
    },
    window = (host, profile = {}) =>
      tagHostMarkup({
        profile,
        character: 1,
        content,
        chosen: { easy: false, mode: "", level: 0 },
        host,
      }),
    pressed = (html) =>
      [...html.matchAll(/data-choice="([^"]+)"[^>]*aria-pressed="true"/g)].map(
        (match) => match[1],
      );

  it("starts with a new run in the first empty slot", () => {
    expect(
      firstHostSlot([
        { slot: 1, run },
        { slot: 2, run: null },
      ]),
    ).toEqual({
      slot: 2,
      resume: false,
    });
    expect(firstHostSlot([{ slot: 1, run }])).toEqual({
      slot: 1,
      resume: true,
    });
  });
  it("offers the unlocked levels, how many players, who can join and the save slots", () => {
    const html = window({ slots: [{ slot: 1, run: null }], slot: 1 });
    expect(pressed(html)).toEqual(["level:0", "players:2", "listed", "slot:1"]);
    expect(html).toContain('data-tag="host-open"');
    expect(html).not.toContain('data-tag="host-resume"');
    expect(html).not.toContain('data-level="-1"');
    expect(
      window({ slots: [], slot: null }, { relicless_unlocked: true }),
    ).toContain('data-level="-1"');
  });
  it("shows a saved run's own level, which cannot be changed", () => {
    const html = window({ slots: [{ slot: 1, run }], slot: 1, resume: true });
    expect(pressed(html)).toContain("resume");
    expect(html).toContain("<b>Level 2</b>");
    expect(html).not.toContain("data-level=");
    const over = window({ slots: [{ slot: 1, run }], slot: 1, resume: false });
    expect(pressed(over)).toContain("overwrite");
    expect(over).toContain('data-level="0"');
  });
  it("turns a level button into the run's options and back", () => {
    for (const value of ["easy", "mode:hard", "3", "-1"])
      expect(levelChoiceOf({ level: 0, ...choiceToLevel(value) })).toBe(value);
  });
});

describe("Quick Match", () => {
  it("asks the queue again when a setting changes, without a second search", async () => {
    const urls = [];
    globalThis.WebSocket = class {
      constructor(url) {
        urls.push(new URL(url).searchParams.get("q"));
        this.close = vi.fn();
      }
    };
    globalThis.document ??= { querySelector: () => null };
    let level = 1;
    const quick = new QuickMatch({
      mode: "tag",
      dialog() {},
      endpoint: () => "https://rooms.test",
      ticket: () => ({ level }),
    });
    quick.start();
    await vi.waitFor(() => expect(urls).toHaveLength(1));
    const first = quick.ws;
    level = 4;
    quick.searchAgain();
    await vi.waitFor(() => expect(urls).toHaveLength(2));
    expect(urls[1]).toBe('{"level":4}');
    expect(first.close).toHaveBeenCalled();
    expect(quick.state).toBe("connecting");
    quick.finish("stopped");
    quick.searchAgain();
    expect(urls).toHaveLength(2);
  });
});

describe("the Draft Duels lobby", () => {
  it("puts Quick Match before Join and Host", () => {
    const content = {
      playable: [0],
      packs: [],
      cards: [],
      characters: {
        0: { name: "Yami Yugi", sprite: "y.png", pack: "P", cards: [] },
      },
    };
    const html = draftCharacterSelect(content, 0, () => "");
    expect(
      [
        ...html.matchAll(/class="start-run[^"]*" data-collector="([^"]+)"/g),
      ].map((match) => match[1]),
    ).toEqual(["draft-quick", "draft-join", "draft-host"]);
  });
});
