// A Trap Monster imported in the Mod Maker keeps its ATK/DEF for the duel engine (Farn Magi on Discord, 2027-01-01).
import { expect, it } from "vitest";
import { loadMaker } from "./helpers/maker_blocks.mjs";
import { normalizeCard } from "../../android/web/src/mods/mod-merge.js";

const TIMEOUT = 60000;
const SHADDOLL_CORE = {
  id: 4904633,
  name: "Shaddoll Core",
  desc: "",
  type: 0x20004, // Continuous Trap
  race: 2, // Spellcaster
  attribute: 32, // DARK
  level: 9,
  atk: 1450,
  def: 1950,
};

it(
  "reaches the game with its monster numbers, as a Trap",
  async () => {
    await loadMaker();
    const { edoproCard } = await import("../../mod-maker/edopro.js");
    const { card } = normalizeCard(edoproCard(SHADDOLL_CORE));
    expect(card.type).toBe("Trap Card");
    expect(card.data).toMatchObject({
      type: SHADDOLL_CORE.type,
      level: 9,
      attack: 1450,
      defense: 1950,
      race: "2",
      attribute: 32,
    });
    const plain = normalizeCard(edoproCard({ ...SHADDOLL_CORE, race: 0 }));
    expect(plain.card.data.attack).toBe(0);
  },
  TIMEOUT,
);
