// The small things agreed on Discord (2027-01-01): dots for the copies in the Deck, Up and Down in the card window,
// negations in the duel log, and the Mod Maker's lists of everything a mod it builds on adds.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  groupStacks,
  stackButton,
} from "../../android/web/src/deck/deck-stacks.js";

import { negationLine } from "../../android/web/src/engine/log-lines.js";
import { seatLogs } from "../../android/web/src/engine/tag-duel.js";
import { installCardNav } from "../../android/web/src/cards/card-nav.js";
import { depLists, withRows } from "../../mod-maker/dep-lists.js";

describe("dots in the Collection pane", () => {
  const TILE =
    '<button class="cardbtn" data-pick="0" aria-pressed="false"></button>';
  // The Collection pane of a pool with `owned` copies of one card, the first `inDeck` of them in the Deck.
  const pane = (owned, inDeck) => {
    const copies = Array.from({ length: owned }, (_, i) => i),
      selected = copies.slice(0, inDeck),
      rest = copies.slice(inDeck),
      stacks = groupStacks(rest, { pool: copies.map(() => 5) }, selected);
    return stackButton(TILE, stacks.stack(rest[0]), {
      attr: "data-pick",
      pane: "collection",
    });
  };
  const dots = (html) =>
    [...html.matchAll(/<i class="(on)?"><\/i>/g)].map((dot) => !!dot[1]);

  it("are filled for the copies in the Deck", () => {
    expect(dots(pane(3, 1))).toEqual([true, false, false]);
    expect(dots(pane(3, 0))).toEqual([false, false, false]);
  });
  it("show even when only one copy is left", () => {
    expect(dots(pane(3, 2))).toEqual([true, true, false]);
    expect(pane(3, 2)).toContain("2 of 3 copies in the Deck");
  });
  it("are left out for a card owned once", () => {
    expect(pane(1, 0)).not.toContain("stack-pips");
  });
  it("become a count past 5 copies", () => {
    expect(pane(8, 3)).toContain('stack-count on">3/8<');
  });
});

describe("Up and Down in the card window", () => {
  const listeners = {},
    buttons = {};
  beforeEach(() => {
    for (const step of ["add", "remove"])
      buttons[step] = { disabled: false, click: vi.fn() };
    vi.stubGlobal("document", {
      addEventListener: (type, run) => (listeners[type] = run),
    });
    installCardNav({
      modal: {
        open: true,
        addEventListener() {},
        querySelector: (selector) =>
          buttons[/data-inspect-deck-do="(\w+)"/.exec(selector)?.[1]] || null,
      },
    });
  });
  const press = (key) => {
    const event = { key, target: null, preventDefault: vi.fn() };
    listeners.keydown(event);
    return event;
  };

  it("press + and −", () => {
    press("ArrowUp");
    expect(buttons.add.click).toHaveBeenCalledOnce();
    expect(buttons.remove.click).not.toHaveBeenCalled();
    press("ArrowDown");
    expect(buttons.remove.click).toHaveBeenCalledOnce();
  });
  it("do nothing at the limit, without scrolling the window", () => {
    buttons.add.disabled = true;
    expect(press("ArrowUp").preventDefault).toHaveBeenCalled();
    expect(buttons.add.click).not.toHaveBeenCalled();
  });
  it("are left to the window when the card cannot go in a deck", () => {
    delete buttons.add;
    expect(press("ArrowUp").preventDefault).not.toHaveBeenCalled();
  });
});

describe("negations in the duel log", () => {
  it("say whose card it was, swapped for the other seat", () => {
    const lines = [
      negationLine(0, "Raigeki"),
      negationLine(1, "Your Own Deck"),
    ];
    expect(lines).toEqual([
      "Your Raigeki was negated.",
      "Opponent’s Your Own Deck was negated.",
    ]);
    expect(seatLogs(lines, 1)).toEqual([
      "Opponent’s Raigeki was negated.",
      "Your Your Own Deck was negated.",
    ]);
  });
});

describe("the Mod Maker's lists from a dependency", () => {
  const FILES = {
    "relics.json": {
      add: [
        { key: "cursed_gale", name: "Gale", blocks: [{}] },
        { key: "storm", fused_from: ["ankh", "cursed_gale"], description: "X" },
        { name: "no key" },
      ],
    },
    "packs.json": { add: [{ id: "P", name: "Pack", common: [1], rare: [2] }] },
    "cards/cards.json": {
      add: [{ id: 7, packs: [{ pack: "P", rarity: "Ultra Rare" }] }],
    },
    "curses.json": { add: [{ key: "howl", name: "Howl", description: "Y" }] },
    "characters.json": {
      add: [
        { key: "lyra", name: "Lyra", loadouts: [{ name: "Second" }] },
        { key: "boss", name: "Boss", playable: false, opponent: true },
      ],
    },
    "weights.json": { shop_categories: { wind: { name: "Wind cards" } } },
  };
  const lists = depLists(
    (path) => FILES[path] || null,
    () => "from blocks",
  );

  it("hold its relics, packs, curses, duelists, opponents and shop categories", () => {
    expect(lists.relics).toMatchObject([
      { key: "cursed_gale", shadow: true, description: "from blocks" },
      { key: "storm", fused: true, description: "X" },
    ]);
    expect(lists.packs).toMatchObject([{ id: "P", cards: 3, rare: [2, 7] }]);
    expect(lists.curses).toMatchObject([{ key: "howl", name: "Howl" }]);
    expect(lists.characters).toMatchObject([
      { id: "lyra", loadouts: ["Standard", "Second"] },
    ]);
    expect(lists.opponents).toEqual([{ id: "boss", name: "Boss" }]);
    expect(lists.categories).toMatchObject([
      { key: "wind", name: "Wind cards" },
    ]);
  });
  it("are empty for a mod without those files", () => {
    for (const rows of Object.values(depLists(() => null))) {
      expect(rows).toEqual([]);
    }
  });
  it("never replace a row the game has", () => {
    const base = [{ key: "a", name: "Game" }];
    expect(
      withRows(
        base,
        [{ key: "a", name: "Mod" }, { key: "b" }, { key: "b" }],
        "key",
      ),
    ).toEqual([...base, { key: "b" }]);
  });
});
