// Special Summons that did not happen. The core offers Magician of Black Chaos again when its Tributes left no Monster Zone
// free, and the CPU picked it again without end (review of 1,000 player decks, Dec 31: 6,000 decisions in one turn).
// While nothing on our side has changed since, the same summon is left out of the CPU's choices.

const ownState = (duel, p, L) =>
  [L.HAND, L.MZONE, L.SZONE, L.GRAVE]
    .map((zone) =>
      duel
        .query(p, zone)
        .map((c) => (c ? `${c.code}.${c.position}` : "-"))
        .join(),
    )
    .join("|") + `|${duel.turn}|${duel.lp[p]}`;

// Called with each answer to a Main Phase prompt: `code` is the card being Special Summoned, or 0 for any other answer.
export function noteSpecialSummon(duel, p, code, L) {
  duel.specialTry = code ? { p, code, state: ownState(duel, p, L) } : null;
}

// The Special Summons of `list` still worth offering, or null when none of them just failed.
export function withoutFailedSummons(duel, p, list, L) {
  if (!duel.specialTry && !duel.failedSpecials) return null;
  const state = ownState(duel, p, L);
  if (duel.failedSpecials?.state !== state) duel.failedSpecials = null;
  const last = duel.specialTry;
  if (last?.p === p && last.state === state) {
    duel.failedSpecials ??= { state, codes: new Set() };
    duel.failedSpecials.codes.add(last.code);
  }
  const failed = duel.failedSpecials?.codes;
  if (!failed || !list.some((c) => failed.has(c.code))) return null;
  return list.map((c, i) => i).filter((i) => !failed.has(list[i].code));
}
