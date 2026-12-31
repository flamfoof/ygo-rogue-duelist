// Which card is marked "Activating" while a chain is built and resolved (selection-feedback.js).
import { describe, expect, it } from "vitest";
import { activatingCard } from "../../android/web/src/duel/selection-feedback.js";

const HAND = 2;
const MONSTERS = 4;
const GRAVE = 16;
const player = (cards = {}) => ({
  hand: [],
  monsters: [],
  spells: [],
  ...cards,
});
const link = (code, controller, location, sequence, more = {}) => ({
  code,
  player: controller,
  controller,
  location,
  sequence,
  ...more,
});

describe("the activating card", () => {
  const players = [
    player({ hand: [{ code: 10 }, { code: 11 }] }),
    player({ monsters: [null, { code: 20 }] }),
  ];

  it("is the newest chain link that still applies", () => {
    const first = link(11, 0, HAND, 1);
    const second = link(20, 1, MONSTERS, 1);
    expect(activatingCard([first, second], players)).toEqual({
      controller: 1,
      location: MONSTERS,
      sequence: 1,
    });
    expect(
      activatingCard([first, { ...second, inactive: true }], players),
    ).toEqual({ controller: 0, location: HAND, sequence: 1 });
  });

  it("is nothing without a chain", () => {
    expect(activatingCard([], players)).toBeNull();
    expect(activatingCard(undefined, players)).toBeNull();
  });

  it("is nothing once another card is in its place, or in the Graveyard", () => {
    expect(activatingCard([link(99, 0, HAND, 1)], players)).toBeNull();
    expect(activatingCard([link(20, 1, GRAVE, 0)], players)).toBeNull();
  });
});
