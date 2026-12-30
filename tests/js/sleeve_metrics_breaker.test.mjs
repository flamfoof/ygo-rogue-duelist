// The Breaker the Magical Warrior sleeve: oppBackrowDestroyed counts the opponent's Spells and Traps your effects destroy.
import { describe, expect, it } from "vitest";
import {
  observeSleeveMessage,
  sleeveMetrics,
} from "../../android/web/src/cosmetics/sleeve-metrics.js";
import { L, M } from "../../android/web/src/engine/engine.js";

const TRAP = 1,
  MONSTER = 2,
  BY_EFFECT = 0x41, // REASON_DESTROY | REASON_EFFECT
  BY_BATTLE = 0x21,
  BY_RULE = 0x401;

function backrowDestroyed({
  resolvingPlayer = 0,
  card = TRAP,
  controller = 1,
  location = L.SZONE,
  sequence = 0,
  reason = BY_EFFECT,
}) {
  const duel = {
    lp: [8000, 8000],
    data: { [TRAP]: { type: 0x4 }, [MONSTER]: { type: 0x1 } },
    activeChain: [{ link: 1, player: resolvingPlayer, code: TRAP }],
    query: () => [],
    name: String,
  };
  observeSleeveMessage(duel, { type: M.CHAIN_SOLVING, chain_size: 1 });
  observeSleeveMessage(duel, {
    type: M.MOVE,
    card,
    reason,
    from: { controller, location, sequence },
    to: { controller, location: L.GRAVE },
  });
  return sleeveMetrics(duel).oppBackrowDestroyed;
}

describe("Breaker sleeve counter", () => {
  it("counts the opponent's Spells and Traps your effect destroys, Field Zone and Trap Monsters included", () => {
    expect(backrowDestroyed({})).toBe(1);
    expect(backrowDestroyed({ sequence: 5 })).toBe(1);
    expect(backrowDestroyed({ location: L.MZONE })).toBe(1);
  });
  it("ignores your own cards, monsters, battle, the rules and the opponent's effects", () => {
    expect(backrowDestroyed({ controller: 0 })).toBe(0);
    expect(backrowDestroyed({ card: MONSTER, location: L.MZONE })).toBe(0);
    expect(backrowDestroyed({ location: L.MZONE, reason: BY_BATTLE })).toBe(0);
    expect(backrowDestroyed({ reason: BY_RULE })).toBe(0);
    expect(backrowDestroyed({ resolvingPlayer: 1 })).toBe(0);
  });
});
