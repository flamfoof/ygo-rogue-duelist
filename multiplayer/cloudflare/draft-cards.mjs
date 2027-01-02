// Every card the Draft Worker knows: the game's own (collector-cards.json) and those of the mods players use
// (draft-mods.mjs). Ids are passcodes, so one list serves every room.
import gameCards from "./collector-cards.json" with { type: "json" };

// [{ id, name, type, data: { type, alias } }]
export const cards = [...gameCards];
export const cardsById = new Map(cards.map((card) => [card.id, card]));

// Adds the cards that are not known yet. A card keeps the name and type it was first added with.
export function addCards(added) {
  for (const card of added) {
    if (cardsById.has(card.id)) continue;
    cards.push(card);
    cardsById.set(card.id, card);
  }
}
