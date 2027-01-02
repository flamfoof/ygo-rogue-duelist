// Additional Field Spaces, a room option of Tag Duels: one to three columns of zones beside the usual five, for both sides.
// They need the patched core (tools/onslaught_engine), which keeps them in slots a duel without Extra Monster Zones
// and Pendulum Zones leaves free: Monster Zones 5 to 7 and Spell & Trap Zones 6 to 8. Slot 5 stays the Field Zone.
import {
  OcgDuelMode as D,
  OcgLocation as L,
} from "../../vendor/package/dist/index.js";

export const MAX_EXTRA_ZONES = 3;
// Their place in DuelEngine.start(...) and in a replay, which has none for the usual field.
export const EXTRA_ZONES_ARGUMENT = 12;
const MAIN_COLUMNS = 5;
const FIELD_ZONE = 5;
// The Spell & Trap Zone that has no bit of its own in the core's zone masks: with three added columns it takes the
// Field Zone's.
const LAST_SPELL_ZONE = 8;
const SPELL_BITS = 8;

// The patched core for a duel with added columns. A mod can ask for Extra Monster Zones in every duel (Rogue Duelist
// Expanded does); the added columns already use those slots, so the duel goes without them.
export function withoutSharedZones(core) {
  const shared = BigInt(D.EMZONE) | BigInt(D.FSX_MMZONE);
  return {
    ...core,
    createDuel: (options) =>
      core.createDuel({
        ...options,
        flags: BigInt(options.flags) & ~shared,
      }),
  };
}

// The Tag view's extras for the board of such a duel. The same mod marks in them that it should draw its zones, which
// would show the cards of the added columns a second time.
export const withoutDrawnZones = (ui, extraZones = 0) =>
  extraZones ? { ...ui, rdTagField: null } : ui;

// The slots of one row of the board, from its first column to its last.
export const columnSlots = (location, extraZones = 0) =>
  Array.from({ length: MAIN_COLUMNS + extraZones }, (_, column) =>
    location === L.SZONE && column >= MAIN_COLUMNS ? column + 1 : column,
  );

// The grid column of the board's `index`th zone in a row: the sides face each other, so the opponent's usual five run
// from right to left. The added columns stand right of them and push the piles there aside.
const FIRST_COLUMN = 3;
const LAST_COLUMN = 7;
export const gridColumn = (player, index) =>
  player && index < MAIN_COLUMNS ? LAST_COLUMN - index : FIRST_COLUMN + index;
const BOARD_COLUMNS = 9;
// The board's style attribute: how many columns its grid has (_02-duel-field.scss).
export const boardStyle = (extraZones = 0) =>
  extraZones ? ` style="--field-columns:${BOARD_COLUMNS + extraZones}"` : "";

// Where a slot stands in its row, from 1 (the Field Zone counts as the sixth Spell & Trap Zone).
export const zoneNumber = (location, sequence) =>
  location === L.SZONE && sequence > FIELD_ZONE ? sequence : sequence + 1;

// The slot that a Spell & Trap bit (0 to 7) of the core's zone masks stands for.
export const spellSlotOfBit = (bit, extraZones = 0) =>
  bit === FIELD_ZONE && extraZones === MAX_EXTRA_ZONES ? LAST_SPELL_ZONE : bit;

// One player's locked zones with every zone at its own bit: Monster Zones from 0, Spell & Trap Zones from 8.
export function lockedZones(mask, extraZones = 0) {
  const shared = 1 << (SPELL_BITS + FIELD_ZONE);
  if (extraZones !== MAX_EXTRA_ZONES || !(mask & shared)) return mask;
  return (mask & ~shared) | (1 << (SPELL_BITS + LAST_SPELL_ZONE));
}

// Card scripts tell the Field Zone and the zones they don't know by their number (5 and up). With added columns only
// the Field Zone is meant.
export const extraZoneRules = (extraZones) => `
Debug.SetExtraColumns(${extraZones})
local function in_column(location,sequence)
  if location&LOCATION_ONFIELD==0 then return sequence<${MAIN_COLUMNS} end
  return location&LOCATION_SZONE==0 or sequence~=${FIELD_ZONE}
end
function Card.IsInColumn(c)
  return in_column(c:GetLocation(),c:GetSequence())
end
function Card.IsOutOfColumn(c)
  return not c:IsInColumn()
end
function Card.WasInColumn(c)
  return in_column(c:GetPreviousLocation(),c:GetPreviousSequence())
end
function Card.WasOutOfColumn(c)
  return not c:WasInColumn()
end
`;

const SEQUENCE_CHECKS = [
  [/:GetSequence\(\)\s*(?:<\s*5|<=\s*4)(?!\d)/g, ":IsInColumn()"],
  [/:GetSequence\(\)\s*(?:>\s*4|>=\s*5)(?!\d)/g, ":IsOutOfColumn()"],
  [/:GetPreviousSequence\(\)\s*(?:<\s*5|<=\s*4)(?!\d)/g, ":WasInColumn()"],
  [/:GetPreviousSequence\(\)\s*(?:>\s*4|>=\s*5)(?!\d)/g, ":WasOutOfColumn()"],
  // Main Monster Zones: the first five slots only.
  [/\bLOCATION_MMZONE\b/g, "LOCATION_MZONE"],
];
// A card script for a duel with added columns.
export const extraZoneScript = (source) =>
  SEQUENCE_CHECKS.reduce(
    (text, [check, replacement]) => text.replace(check, replacement),
    source,
  );
