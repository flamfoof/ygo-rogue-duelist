// The rules for Draft Onslaught's own cards, the Hourfae (assets/data/hourfae-cards.json): 1 copy of each and at most 3
// that reverse the turn order in a Deck. Shared by the client (draft-ui.js) and the rooms Worker (onslaught-room.mjs);
// `own` is the list of those cards, which only three-seat rooms use.
import { deckCards } from "../collector/collector-rules.js";

const MOST_REVERSALS = 3;

// The mode's own cards and Tokens in the client's content, for looking a card up by its id.
export const onslaughtCardList = (content) => [
  ...(content.onslaughtCards || []),
  ...(content.onslaughtTokens || []),
];

const byId = (own) => new Map(own.map((card) => [card.id, card]));

// What is wrong with a Deck beyond the usual Draft rules, as messages for the player.
export function onslaughtDeckErrors(deck, own) {
  const known = byId(own);
  const used = deckCards(deck)
    .map((id) => known.get(id))
    .filter(Boolean);
  const errors = used
    .filter((card, i) => used.indexOf(card) !== i)
    .map((card) => `${card.name} is limited to 1 copy.`);
  if (used.filter((card) => card.reverses).length > MOST_REVERSALS)
    errors.push(
      `A Deck can hold at most ${MOST_REVERSALS} cards that reverse the turn order.`,
    );
  return [...new Set(errors)];
}

// The pool without the copies that would break those rules, for filling up a Deck when time runs out. Cards already in
// `deck` are kept first.
export function usablePool(deck, pool, own) {
  const known = byId(own);
  const reversals = [...new Set([...deckCards(deck), ...pool])]
    .filter((id) => pool.includes(id) && known.get(id)?.reverses)
    .slice(0, MOST_REVERSALS);
  return pool.filter((id, i) => {
    const card = known.get(id);
    if (!card) return true;
    return pool.indexOf(id) === i && (!card.reverses || reversals.includes(id));
  });
}

export const withoutOwnCards = (pool, own) => {
  const known = byId(own);
  return pool.filter((id) => !known.has(id));
};
