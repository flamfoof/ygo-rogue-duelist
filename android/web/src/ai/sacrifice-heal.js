// Altar for Tribute and Mystik Wok: give up a monster of ours for Life Points. Without a rule the CPU played them whenever its
// Life Points were under 8000 and gave up Chaos Command Magician at 7850 (review of 1,000 player decks, Dec 31).
const SACRIFICE_HEALS = new Set(["Altar for Tribute", "Mystik Wok"]);
const REMOVES = /destroy|banish|return|take control|tribute/i;

export const isSacrificeHeal = (name) => SACRIFICE_HEALS.has(name);

// The monster of ours to give up now, or null: one their live chain link removes anyway, or the best one when the declared
// attack or their burn on the chain would end the Duel and its Life Points keep us alive.
export function sacrificePick({ e, p, own, same, gain, incoming }) {
  const links = (e.activeChain || []).filter(
    (link) => !link.inactive && link.player !== p,
  );
  const lost = own.filter((c) =>
    links.some(
      (link) =>
        REMOVES.test(e.cards.get(link.code)?.desc || "") &&
        (link.targets || []).some((target) => same(target, c)),
    ),
  );
  const best = (list) => [...list].sort((a, b) => gain(b) - gain(a))[0];
  if (lost.length && gain(best(lost)) > 0) return best(lost);
  const hit = incoming();
  if (hit < e.lp[p]) return null;
  const spare = own.filter((c) => !same(c, e.attackTarget));
  return spare.length && e.lp[p] + gain(best(spare)) > hit ? best(spare) : null;
}
