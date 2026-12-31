// The ban and limit lists of a Draft Onslaught room with the shop ("Ban and limit shop" in
// docs/online-ideas/draft-onslaught.md on the online-ideas branch), for the client and the Worker. A room's lists are
// room.onslaught.lists: [{ id, name, limit, price, round, fixed }], limit = copies of that card name a Deck may hold,
// fixed = always on the list (startingLists in onslaught-bans.mjs).

export const MAX_COPIES = 3;
// Coins to put a card on a list, by the copies it leaves. Taking it off costs the same.
export const LIST_PRICES = { 0: 120, 1: 80, 2: 50 };

export const copyLimit = (lists, name) =>
  lists?.find((entry) => entry.name === name)?.limit ?? MAX_COPIES;

// `items` without the copies over the lists' limits; `nameOf(item)` is the item's card name. Items without one stay.
export function withinLists(items, lists, nameOf) {
  if (!lists?.length) return items;
  const copies = new Map();
  return items.filter((item) => {
    const name = nameOf(item);
    if (!name) return true;
    const count = (copies.get(name) || 0) + 1;
    if (count > copyLimit(lists, name)) return false;
    copies.set(name, count);
    return true;
  });
}

// What a Deck breaks on the lists, one sentence per card.
export function listErrors({ main = [], extra = [] }, lists, nameOf) {
  const names = [...main, ...extra].map(nameOf);
  return (lists || [])
    .filter(
      ({ name, limit }) =>
        names.filter((other) => other === name).length > limit,
    )
    .map(({ name, limit }) =>
      limit ? `${name} is limited to ${limit}.` : `${name} is banned.`,
    );
}
