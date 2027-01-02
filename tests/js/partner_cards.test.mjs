// The teammate's cards in the Tag deck editor (partner-cards.js) and how they stack and sort beside the player's own.
import { describe, expect, it } from "vitest";
import {
  PARTNER_STACK,
  partnerCardMarkup,
  requestCountMarkup,
  requestsAfterTap,
  sharedCollection,
} from "../../android/web/src/multiplayer/partner-cards.js";
import {
  applyTaps,
  groupStacks,
  stackButton,
  tapIntent,
} from "../../android/web/src/deck/deck-stacks.js";
import {
  deckCardsArea,
  deckOrder,
} from "../../android/web/src/deck/deck-editor-view.js";

const OWN = [10, 20],
  PARTNER = [20, 30, 30, 30];
const card = (id) => ({ id, name: `Card ${id}`, data: { type: 2 } });
const view = (trade = {}) => ({
  run: { pool: OWN, selected: [0], new_cards_from: 1 },
  trade: { requested: [], partner: { pool: PARTNER, card_mods: {} }, ...trade },
});
// What a tap on the drawn tile sends: the dataset of its first button.
const tapOn = (html) => ({
  dataset: {
    index: html.match(/data-index="(\d+)"/)[1],
    stackOp: html.match(/data-stack-op="(\w+)"/)?.[1],
  },
});
const tile = (shared, i) =>
  partnerCardMarkup({
    id: shared.run.pool[i],
    index: i,
    name: "Card",
    image: "card.jpg",
    requested: shared.requested.includes(i),
  });

describe("shared collection", () => {
  it("adds the teammate's cards behind the player's own and marks none as new", () => {
    const { run, requested } = sharedCollection(
      view({
        requested: [1],
        partner: { pool: PARTNER, card_mods: { 0: [100] } },
      }),
    );
    expect(run.pool).toEqual([...OWN, ...PARTNER]);
    expect(run.partner_from).toBe(2);
    expect(run.card_mods).toEqual({ 2: [100] });
    expect(run.new_cards_from).toBe(6);
    expect(requested).toEqual([3]);
  });

  it("is off while the host sends no teammate's cards", () => {
    expect(sharedCollection({ run: { pool: OWN }, trade: {} })).toBeNull();
    expect(sharedCollection({ run: { pool: OWN } })).toBeNull();
  });

  it("prefers the requests still on their way", () => {
    expect(sharedCollection(view({ requested: [1] }), [0]).requested).toEqual([
      2,
    ]);
  });
});

describe("stacks", () => {
  const stacksFor = (shared) =>
    groupStacks([0, 1, 2, 3, 4, 5], shared.run, [0, ...shared.requested]);

  it("never mix the teammate's copies with the player's", () => {
    expect(stacksFor(sharedCollection(view())).order).toEqual([0, 1, 2, 3]);
  });

  it("request one more copy per tap, past the Deck's copy limit, then none", () => {
    let requests = [];
    const counts = [];
    for (let tap = 0; tap < 4; tap++) {
      const shared = sharedCollection(view({ requested: requests })),
        group = stacksFor(shared).stack(3),
        html = stackButton(tile(shared, 3), group, {
          attr: "data-index",
          ...PARTNER_STACK,
        });
      requests = applyTaps(shared.run, shared.requested, [
        tapIntent(tapOn(html), "index"),
      ]).selected.map((i) => i - shared.run.partner_from);
      counts.push(requests.length);
    }
    expect(counts).toEqual([1, 2, 3, 0]);
  });

  it("say how many copies are requested", () => {
    const shared = sharedCollection(view({ requested: [1] })),
      html = stackButton(tile(shared, 3), stacksFor(shared).stack(3), {
        attr: "data-index",
        ...PARTNER_STACK,
      });
    expect(html).toContain('aria-label="1 of 3 copies requested"');
    expect(html).toContain('aria-label="Request one copy fewer"');
    expect(html).toContain("selected");
  });
});

describe("cards in the teammate's deck", () => {
  // The teammate's pool: 20, then three copies of 30. As shared indices: 2, then 3-5.
  const withDeck = (deck, requested = []) =>
    sharedCollection(
      view({
        requested,
        partner: { pool: PARTNER, card_mods: {}, deck },
      }),
    );
  const tap = (index, op = "add") => ({ index, op });

  it("are marked, and keep the other copies at their index", () => {
    const shared = withDeck([0, 2], [1, 2]);
    expect([...shared.inTheirDeck]).toEqual([2, 4]);
    expect(shared.run.pool).toEqual([...OWN, ...PARTNER]);
    expect(shared.requested).toEqual([3]);
  });

  it("can't be requested with a tap on a tile drawn before they went in", () => {
    expect(requestsAfterTap(withDeck([1]), tap(3))).toBeNull();
    expect(requestsAfterTap(withDeck([1]), tap(3, "toggle"))).toBeNull();
  });

  it("are never picked by further taps on a stack", () => {
    const requests = [];
    let last = [];
    for (let i = 0; i < 4; i++) {
      last = requestsAfterTap(withDeck([2], last), tap(3));
      requests.push(last);
    }
    expect(requests).toEqual([[1], [1, 3], [1, 3], [1, 3]]);
  });
});

describe("labels", () => {
  // The styles show "Card Requested" on a selected tile and "Partner’s Card" on any other highlighted one.
  const selected = (html) => /class="cardbtn[^"]* selected[ "]/.test(html);

  it("are on the teammate's tiles, whether the card is requested or not", () => {
    for (const requested of [[], [1]]) {
      const html = tile(sharedCollection(view({ requested })), 3);
      expect(html).toContain("Partner’s Card");
      expect(html).toContain("Card Requested");
      expect(selected(html)).toBe(requested.length > 0);
    }
  });

  it("call a stack requested when any of its copies is", () => {
    const shared = sharedCollection(view({ requested: [3] })),
      stacks = groupStacks([2, 3, 4, 5], shared.run, shared.requested),
      html = stackButton(tile(shared, 3), stacks.stack(3), {
        attr: "data-index",
        ...PARTNER_STACK,
      });
    expect(selected(html)).toBe(true);
  });
});

describe("deck editor", () => {
  const editor = (settings = {}) => ({
    deckFilter: "All",
    deckSort: "Newest",
    deckStatus: "Any",
    ...settings,
  });
  // Own cards 0-3 (0 in the Deck), the teammate's 4-6. Names sort them 4, 0, 5, 1, 6, 2, 3 when mixed.
  const names = { 1: "B", 2: "D", 3: "F", 4: "G", 11: "A", 12: "C", 13: "E" };
  const order = (ed, card_marks = {}, selected = [0]) => {
    const { run } = sharedCollection({
      run: { pool: [1, 2, 3, 4], selected, card_marks },
      trade: { partner: { pool: [11, 12, 13] } },
    });
    return deckOrder(ed, {
      pool: run.pool,
      selected,
      lookup: (id) => ({ ...card(id), name: names[id] }),
      run,
      searchKey: "partner-test",
    });
  };
  const YES = 1,
    NO = -1;

  it("keeps the teammate's cards in one block after the player's own, in every sort", () => {
    expect(order(editor({ deckSort: "Name" }))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(order(editor())).toEqual([3, 2, 1, 0, 6, 5, 4]);
  });

  it("puts that block before the player's cards marked No", () => {
    const marks = { 1: NO, 3: NO };
    for (const deckStatus of ["Any", "Marked"])
      expect(order(editor({ deckSort: "Name", deckStatus }), marks)).toEqual([
        1, 3, 4, 5, 6, 0, 2,
      ]);
  });

  it("keeps a No card that is in the Deck at the top with Deck first", () => {
    const ed = editor({ deckSort: "Name", deckStatus: "First" });
    expect(order(ed, { 1: NO, 3: NO })).toEqual([0, 1, 3, 4, 5, 6, 2]);
  });

  it("keeps a No card's spare copy behind the block while another copy is in the Deck", () => {
    const ed = editor({ deckStatus: "First", deckSplit: 16 }),
      { run } = sharedCollection({
        run: { pool: [1, 1, 2], selected: [0], card_marks: { 1: NO } },
        trade: { partner: { pool: [11] } },
      });
    const cards = deckOrder(ed, {
      pool: run.pool,
      selected: [0],
      lookup: card,
      run,
      searchKey: "partner-test",
    });
    const html = deckCardsArea(
      ed,
      cards,
      [0],
      (i) => `<button class="cardbtn" data-index="${i}"></button>`,
      { run, attr: "data-index", requested: [], partner: PARTNER_STACK },
    );
    const collection = html.slice(html.indexOf("collection-pane"));
    expect(
      [...collection.matchAll(/data-index="(\d+)"/g)].map((m) => +m[1]),
    ).toEqual([2, 3, 1]);
  });

  it("sorts marks inside the block only", () => {
    const ed = editor({ deckSort: "Name", deckStatus: "Marked" });
    expect(order(ed, { 11: NO, 13: YES })).toEqual([0, 1, 2, 3, 6, 5, 4]);
  });

  it("leaves the teammate's cards out of 'In deck'", () => {
    expect(order(editor({ deckStatus: "In" }))).toEqual([0]);
  });

  it("counts only the player's cards in the Collection pane", () => {
    const ed = editor({ deckSplit: 16 }),
      shared = sharedCollection(view());
    const html = deckCardsArea(
      ed,
      [0, 1, 2, 3, 4, 5],
      [0],
      (i) =>
        i < 2
          ? `<button class="cardbtn" data-index="${i}"></button>`
          : tile(shared, i),
      {
        run: shared.run,
        attr: "data-index",
        requested: [],
        partner: PARTNER_STACK,
      },
    );
    expect(html).toMatch(/Collection <span>1<\/span>/);
    expect(html.match(/partner-card /g)).toHaveLength(2);
  });
});

it("shows how many cards the teammate asked for, and nothing without any", () => {
  expect(requestCountMarkup({ requestedMine: [1, 2] })).toContain(">2</span>");
  expect(requestCountMarkup({ requestedMine: [] })).toBe("");
  expect(requestCountMarkup(undefined)).toBe("");
});
