// Draft rooms of players with mods. The Worker deals the boosters, so it has to know the mods' duelists, packs, cards
// and relics: the first player of a set of mods sends them (op "mods", android/web/src/draft/draft-mods.js). A room's
// version ends in the mark of its set ("0.2.75+m<12 hex digits>", mod-loader.js roomVersion), which covers each mod's
// version and settings, so everyone in a room has the same ones.
import { addCards, cardsById } from "./draft-cards.mjs";
import {
  addPacks,
  BASE_WORLD,
  BOOSTER_SIZE,
  isShadowRelic,
  packCards,
  RANDOM_PACK,
} from "./draft-pool.mjs";
import { modDifferences } from "../../android/web/src/mods/mod-differences.js";

const PREFIX = "draft-mods:";
// Durable Object values hold up to 128 KB; text is stored in parts of this many characters.
const PART_LENGTH = 30000;
// Sets of mods kept. The one sent longest ago goes first, unless a room still uses it.
const MAX_SETS = 6;
const MAX_ROWS = { cards: 15000, packs: 1500, characters: 400, relics: 2000 };
const MAX_TEXT = 200;
const MAX_PACK_CARDS = 15000;
const MAX_SETTINGS = 100;

// The mark of a version's set of mods, or null without mods.
export const modMark = (version) =>
  /\+m([0-9a-f]{12})$/.exec(version || "")?.[1] ?? null;
const withoutMark = (version) =>
  String(version).replace(/\+m[0-9a-f]{12}$/, "");

const isText = (value) =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_TEXT;
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
function check(valid) {
  if (!valid) throw Error("The mods' card list could not be read.");
}
function rowsOf(upload, kind) {
  const rows = upload[kind];
  check(Array.isArray(rows) && rows.length <= MAX_ROWS[kind]);
  return rows;
}
const idsOf = (ids) => {
  check(Array.isArray(ids) && ids.length <= MAX_PACK_CARDS);
  check(ids.every(isCount));
  return ids;
};

function readCard([id, name, type, alias, typeName]) {
  check(isCount(id) && isText(name) && isCount(type) && isCount(alias));
  check(isText(typeName));
  return { id, name, type: typeName, data: { type, alias } };
}

function readPack({ id, common, rare, draftOnly }) {
  check(isText(id));
  return {
    id,
    common: idsOf(common),
    rare: idsOf(rare),
    ...(draftOnly ? { draft_only: true } : {}),
  };
}

// A booster needs this many cards of different names.
const opens = (id) =>
  id === RANDOM_PACK ||
  new Set(
    packCards(id)
      .map((card) => cardsById.get(card)?.name)
      .filter(Boolean),
  ).size >= BOOSTER_SIZE;

// A loadout with only boosters that can be opened: the duelist's own pack stands in for the others, and without one
// the boosters are drawn at random (draftPool).
function readLoadout({ name, pack, packs, cards }, known) {
  check(isText(name) && isText(pack) && Array.isArray(packs));
  const usable = (id) => known.has(id) && opens(id);
  const own = usable(pack) ? pack : packs.find(usable);
  return {
    name,
    pack: own ?? "RANDOM",
    starting_packs: own
      ? packs.map((id) => (usable(id) ? id : own))
      : undefined,
    signatures: idsOf(cards).filter((id) => cardsById.has(id)),
  };
}

function readCharacter({ id, standard, alternate }, known) {
  check(isCount(id));
  return {
    id,
    mod_key: true,
    ...readLoadout(standard, known),
    ...(alternate ? { alternate: readLoadout(alternate, known) } : {}),
  };
}

function readRelic([key, weight, price]) {
  check(isText(key) && Number.isFinite(weight) && weight >= 0);
  check(isCount(price));
  return { key, weight, price };
}

// The world (draft-pool.mjs BASE_WORLD) of an uploaded list; its cards and packs become known to the Worker.
function createWorld(upload) {
  check(upload && typeof upload === "object");
  const packs = rowsOf(upload, "packs").map(readPack);
  addCards(rowsOf(upload, "cards").map(readCard));
  addPacks(packs);
  const known = new Set([
    RANDOM_PACK,
    ...BASE_WORLD.draftPacks,
    ...BASE_WORLD.setPacks,
    ...packs.map(({ id }) => id),
  ]);
  const characters = rowsOf(upload, "characters").map((row) =>
    readCharacter(row, known),
  );
  const added = packs.filter(
    ({ id }) =>
      !BASE_WORLD.draftPacks.includes(id) &&
      !BASE_WORLD.setPacks.includes(id) &&
      opens(id),
  );
  const personal = new Set(characters.map(({ pack }) => pack));
  const isDraftPack = ({ id }) => personal.has(id) || id.startsWith("DRAFT-");
  const names = (list) => list.map(({ id }) => id);
  return {
    characters: [...BASE_WORLD.characters, ...characters],
    draftPacks: [...BASE_WORLD.draftPacks, ...names(added.filter(isDraftPack))],
    setPacks: [
      ...BASE_WORLD.setPacks,
      ...names(added.filter((pack) => !isDraftPack(pack) && !pack.draft_only)),
    ],
    relics: rowsOf(upload, "relics")
      .map(readRelic)
      .filter(({ key }) => !isShadowRelic(key)),
  };
}

// The mods a player has on: [{ name, version, settings: { label: value } }].
function readMods(mods) {
  check(Array.isArray(mods) && mods.length <= 50);
  return mods.map(({ name, version, settings = {} }) => {
    check(isText(name) && isText(version));
    const entries = Object.entries(settings);
    check(entries.length <= MAX_SETTINGS);
    check(entries.every(([label, value]) => isText(label) && isText(value)));
    return { name, version, settings };
  });
}

export class DraftMods {
  // `storage`: the Durable Object's.
  constructor(storage) {
    this.storage = storage;
    // mark -> { mods, upload, at, world }
    this.sets = new Map();
  }
  async load() {
    const stored = await this.storage.list({ prefix: PREFIX });
    for (const [key, { count }] of stored) {
      if (!key.startsWith(PREFIX) || !key.endsWith(":meta")) continue;
      const base = key.slice(0, -":meta".length);
      let text = "";
      for (let i = 0; i < count; i++) text += stored.get(`${base}:${i}`);
      const set = JSON.parse(text);
      this.sets.set(base.slice(PREFIX.length), {
        ...set,
        world: createWorld(set.upload),
      });
    }
  }
  worldOf(version) {
    return this.sets.get(modMark(version))?.world ?? BASE_WORLD;
  }
  // The world a room deals from. Mod relics do not work with three or four players in one duel
  // (onslaught-incompatible-list.js).
  worldFor(room) {
    const world = this.worldOf(room.version);
    return room.onslaught ? { ...world, relics: [] } : world;
  }
  // The operation "mods": { version, mods, upload? }. Answers whether the Worker knows this set of mods; a client it does
  // not know it from sends the same again with `upload`. `inUse`: the versions of the open rooms.
  async take({ version, mods, upload }, inUse) {
    const mark = modMark(version);
    if (!mark || this.sets.has(mark)) return { known: true };
    if (!upload) return { known: false };
    const set = { mods: readMods(mods), upload, at: Date.now() };
    const world = createWorld(upload);
    await this.makeRoom(new Set(inUse.map(modMark)));
    const text = JSON.stringify(set);
    const count = Math.ceil(text.length / PART_LENGTH);
    await this.storage.transaction(async (tx) => {
      for (let i = 0; i < count; i++)
        await tx.put(
          `${PREFIX}${mark}:${i}`,
          text.slice(i * PART_LENGTH, (i + 1) * PART_LENGTH),
        );
      await tx.put(`${PREFIX}${mark}:meta`, { count });
    });
    this.sets.set(mark, { ...set, world });
    return { known: true };
  }
  async makeRoom(used) {
    const idle = [...this.sets]
      .filter(([mark]) => !used.has(mark))
      .sort(([, a], [, b]) => a.at - b.at);
    while (this.sets.size >= MAX_SETS && idle.length) {
      const [mark, { mods, upload, at }] = idle.shift();
      const parts = JSON.stringify({ mods, upload, at }).length / PART_LENGTH;
      await this.storage.delete(`${PREFIX}${mark}:meta`);
      for (let i = 0; i < parts; i++)
        await this.storage.delete(`${PREFIX}${mark}:${i}`);
      this.sets.delete(mark);
    }
  }
  // What to change to join a room of `roomVersion` with `version`, or null when the mods are not what differs.
  mismatch(roomVersion, version) {
    const room = modMark(roomVersion),
      own = modMark(version);
    if (room === own || withoutMark(roomVersion) !== withoutMark(version))
      return null;
    const modsOf = (mark) => (mark ? this.sets.get(mark)?.mods : []);
    return modDifferences(modsOf(own), modsOf(room));
  }
}
