// A card dragged from the hand can go to every free zone of the field, added columns included (hand-drag.js legalZones).
import { expect, it } from "vitest";
import { L } from "../../android/web/src/engine/duel.js";
import { columnSlots } from "../../android/web/src/engine/extra-zones.js";
import { legalZones } from "../../android/web/src/duel/hand-drag.js";

const MONSTER = { type: 1, level: 4 };
const TRAP = { type: 4 };
const SLOTS = 9;
const field = [L.MZONE, L.SZONE].flatMap((location) =>
  Array.from({ length: SLOTS }, (_, sequence) => ({
    location,
    sequence,
    empty: true,
  })),
);
const sequences = (card, extraZones) =>
  legalZones(field, card, { L }, extraZones).map(({ sequence }) => sequence);

it.each([0, 1, 2, 3])("with %i added columns", (extraZones) => {
  expect(sequences(MONSTER, extraZones)).toEqual(
    columnSlots(L.MZONE, extraZones),
  );
  expect(sequences(TRAP, extraZones)).toEqual(columnSlots(L.SZONE, extraZones));
});
