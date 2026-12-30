// What a relic is called and says in a three-player room. Changed shadow relics, and those held without their drawback,
// say so: room.onslaught.relicTexts and .clean (multiplayer/cloudflare/onslaught-room.mjs).

export const CHANGED_HINT = "Changed for Draft Onslaught";

// `seat`: who holds it. `free`: offered without its drawback (last place at the midpoint).
export function relicWords(content, room, key, seat, { free = false } = {}) {
  const [name = key, , own = ""] = content.artifacts[key] || [];
  const words = room?.onslaught?.relicTexts?.[key];
  const clean = free || !!room?.onslaught?.clean?.[seat]?.includes(key);
  const changed = clean ? words?.clean : words?.text;
  return { name, text: changed ?? own, changed: !!changed };
}
