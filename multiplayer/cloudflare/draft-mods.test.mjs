// Draft rooms of players with mods (draft-mods.mjs): a mod's duelist, boosters and relics are dealt, other rooms stay as
// they are, and a player whose mods differ is told what to change.
import test from "node:test";
import assert from "node:assert/strict";
import { DraftMods } from "./draft-mods.mjs";
import { BASE_WORLD, draftRelicsFor, packCards } from "./draft-pool.mjs";
import { world } from "./three-seat-world.mjs";

const VERSION = "0.2.75+m0123456789ab";
const OTHER = "0.2.75+mba9876543210";
const DUELIST = 9000;
const FIRST_CARD = 990000001;
const cardIds = Array.from({ length: 12 }, (_, i) => FIRST_CARD + i);

const mods = (settings = {}, version = "1.0.0") => [
  { name: "Test Mod", version, settings: { GX: "on", ...settings } },
];
const upload = () => ({
  cards: cardIds.map((id) => [id, `Mod card ${id}`, 0x21, 0, "Effect Monster"]),
  packs: [
    { id: "MOD-OWN", common: cardIds.slice(0, 10), rare: cardIds.slice(10) },
    { id: "MOD-SET", common: cardIds, rare: cardIds.slice(0, 1) },
    { id: "MOD-SMALL", common: cardIds.slice(0, 2), rare: cardIds.slice(0, 1) },
  ],
  characters: [
    {
      id: DUELIST,
      standard: {
        name: "Mod duelist",
        pack: "MOD-OWN",
        packs: ["MOD-OWN", "MOD-SMALL", "MOD-UNKNOWN"],
        cards: cardIds.slice(0, 2),
      },
    },
  ],
  relics: [
    ["mod_relic", 0.6, 120],
    ["cursed_mod_relic", 0.6, 0],
  ],
});
const duelist = (i, character) => ({
  duelist: {
    id: "p" + i,
    token: "token-" + i + "-".repeat(40),
    name: "P" + i,
    character,
    deck: { main: [], side: [], extra: [] },
  },
});

test("a mod duelist is dealt the mod's boosters once the Worker knows the mod", async () => {
  const { call } = await world();
  const as = { version: VERSION };
  assert.equal(
    (await call(0, "mods", { ...as, mods: mods() })).known,
    false,
    "asks for the cards",
  );
  await call(0, "mods", { ...as, mods: mods(), upload: upload() });
  assert.equal((await call(1, "mods", { ...as, mods: mods() })).known, true);

  const first = await call(0, "register", { ...as, ...duelist(0, DUELIST) });
  const pool = JSON.stringify(first);
  assert.ok(
    cardIds.some((id) => pool.includes(String(id))),
    "holds the mod's cards",
  );
  await call(1, "register", { ...as, ...duelist(1, 0) });
  const { room } = await call(0, "host", as);

  await call(2, "mods", {
    version: OTHER,
    mods: mods({ GX: "off" }),
    upload: upload(),
  });
  await call(2, "register", { version: OTHER, ...duelist(2, 0) });
  const refused = await call(
    2,
    "join",
    { version: OTHER, code: room.code },
    400,
  );
  assert.match(
    refused.error,
    /Test Mod, GX: you have off, they have on\..*Change this in Mods/,
  );
  await call(1, "join", { ...as, code: room.code });
});

test("without the mod its duelist is refused", async () => {
  const { call } = await world();
  await call(0, "register", duelist(0, DUELIST), 400);
});

test("a set of mods has its own boosters and relics and survives a restart", async () => {
  const values = new Map();
  const storage = {
    list: async () => values,
    put: async (key, value) => values.set(key, structuredClone(value)),
    delete: async (key) => values.delete(key),
    transaction: (job) => job(storage),
  };
  const before = new DraftMods(storage);
  await before.take({ version: VERSION, mods: mods(), upload: upload() }, []);
  const after = new DraftMods(storage);
  await after.load();
  const mine = after.worldOf(VERSION);
  assert.deepEqual(mine, before.worldOf(VERSION));
  assert.ok(mine.draftPacks.includes("MOD-OWN"));
  assert.ok(mine.setPacks.includes("MOD-SET"));
  assert.ok(!mine.setPacks.includes("MOD-SMALL"), "too small for a booster");
  assert.deepEqual(mine.characters.at(-1).starting_packs, [
    "MOD-OWN",
    "MOD-OWN",
    "MOD-OWN",
  ]);
  const relics = draftRelicsFor("0.2.75", mine);
  assert.ok(relics.includes("mod_relic"));
  assert.ok(!relics.includes("cursed_mod_relic"), "no shadow relics");
  assert.equal(after.worldFor({ version: VERSION }), mine);
  const onslaught = after.worldFor({ version: VERSION, onslaught: {} });
  assert.ok(!draftRelicsFor("0.2.75", onslaught).includes("mod_relic"));
  assert.deepEqual(onslaught.draftPacks, mine.draftPacks);
  assert.equal(after.worldOf("0.2.75"), BASE_WORLD);
  assert.equal(packCards("MOD-OWN").length, 12);
});

test("old sets of mods make room, except one that a room uses", async () => {
  const values = new Map();
  const storage = {
    list: async () => values,
    put: async (key, value) => values.set(key, value),
    delete: async (key) => values.delete(key),
    transaction: (job) => job(storage),
  };
  const store = new DraftMods(storage);
  const version = (n) => `0.2.75+m${String(n).padStart(12, "0")}`;
  for (let n = 0; n < 8; n++)
    await store.take({ version: version(n), mods: mods(), upload: upload() }, [
      version(0),
    ]);
  assert.equal(store.sets.size, 6);
  assert.notEqual(store.worldOf(version(0)), BASE_WORLD);
  assert.equal(store.worldOf(version(1)), BASE_WORLD);
  assert.equal([...values.keys()].filter((k) => k.endsWith(":meta")).length, 6);
});

test("broken lists are refused", async () => {
  const store = new DraftMods({});
  for (const broken of [
    {},
    { ...upload(), cards: [["x", "y"]] },
    { ...upload(), packs: [{ id: "P", common: "no", rare: [] }] },
  ])
    await assert.rejects(
      store.take({ version: VERSION, mods: mods(), upload: broken }, []),
      /could not be read/,
    );
});
