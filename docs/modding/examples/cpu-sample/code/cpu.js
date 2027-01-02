// A CPU of your own (Guide > Code > Your own CPU). It is asked about every decision of the CPU's side.
// Return the number of a move, a list of card numbers, or nothing to let the game's CPU decide.
const HINT_DESTROY = 502; // question.hint when a card effect asks what to destroy

// The strongest card of the opponent among the cards on offer, as the list an answer needs.
function strongestOfTheirs(cards) {
  const theirs = cards.filter((card) => card.side === "opponent");
  theirs.sort((a, b) => b.atk - a.atk);
  return theirs.length ? [theirs[0].index] : undefined;
}

export default function sampleCpu(cpu) {
  cpu.add({
    id: "aggressive",

    // Which duels it plays. Leave plays() out to play them all. duel: {mode, cpu, opponent, boss}.
    plays: (duel) => duel.mode !== "watch",

    // memory is an object of your own that lasts for this duel.
    choose(question, memory) {
      memory.decisions = (memory.decisions || 0) + 1;

      if (question.kind === "battle") {
        const empty = question.opponent.monsters.length === 0;
        const attack = question.moves.find((move) => move.does === "attack");
        if (empty && attack) return attack.index;
      }
      if (
        question.kind === "cards" &&
        question.hint === HINT_DESTROY &&
        question.min === 1
      )
        return strongestOfTheirs(question.cards);
      // Nothing returned: the game's CPU decides (its choice is question.gameMove).
    },
  });
}
