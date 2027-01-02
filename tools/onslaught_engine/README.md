# Draft Onslaught engine

The duel engine for Draft Onslaught's three or four players: ygopro-core with two "bench" slots for the players
sitting out (`ygopro-core.patch`).
The game's published engine is unchanged and is what every other mode loads. The rules are in
`docs/online-ideas/draft-onslaught.md` on the `online-ideas` branch.

ygopro-core is AGPL-3.0-or-later (`COPYING`, `LICENSE`). The patch is our whole change to it; anyone who gets the
built engine must be able to get that source too.

## Build

Keep the engine checkouts and toolchain outside the repository. In an empty folder `ENGINE_DIR`:

```sh
git clone https://github.com/n1xx1/ocgcore-wasm && git -C ocgcore-wasm checkout 9f36452
git -C ocgcore-wasm -c core.autocrlf=false submodule update --init   # cpp/ygo is 8e5f4e4
git clone https://github.com/emscripten-core/emsdk && ./emsdk/emsdk install 4.0.9 && ./emsdk/emsdk activate 4.0.9
```

Then, from the repository:

```sh
python tools/ocgcore_package.py && python tools/card_scripts.py      # wrapper and card scripts
bash tools/onslaught_engine/build.sh ENGINE_DIR                      # add "debug" for bounds and memory checks
```

The patch adds only what three or four players need, so the unpatched sources built this way are byte for byte the published
`ocgcore.sync.wasm` of ocgcore-wasm 0.1.2.

## Check

- `npx vitest run tests/js/onslaught` - rules, the swap-out-and-back case and each rotation case. The engine tests
  skip if the engine is not built.
- `node tools/onslaught_engine/compare_builds.mjs android/web/vendor/onslaught/ocgcore.sync.wasm` - ordinary
  two-player duels still give the published engine's messages (card and player hints may come in another order).
- `node tools/onslaught_engine/simulate.mjs 100 4` - random duels of four (or 3) in both turn orders.

The debug build is larger and needs its own JavaScript: to use it, copy `ENGINE_DIR/debug/ocgcore.sync.mjs` over the
`ocgcore.sync-*.js` file of a copy of `android/web/vendor/package/dist` and set `globalThis.window = globalThis`.

## How it works

- `bench.cpp`: changing who fights swaps a side with a bench and relabels every player number; a player who
  stays is untouched. A benched card's effects apply only to cards it targets or equips, its turn counters and timers
  pause, and effects resolving from cards still in play cannot affect it.
- The client drives it through `android/web/src/onslaught/onslaught-duel.js`, which plans each change from the turn
  rules and passes it to the engine with `Debug.Rotate`.

## Additional Field Spaces

Tag Duels can give both sides up to three more columns. `Debug.SetExtraColumns(n)` resizes the zone lists before the duel:
Monster Zones 6 to 8, and Spell & Trap Zones after the Field Zone (sequences 6 to 8). `field.h` holds the bit layout of
those zones in the combined masks. `android/web/src/engine/extra-zones.js` is the client side and rewrites card scripts
that count on five columns. The third added Monster Zone has no bit in "disable a zone" effects, so none can lock it.

## Leaving midway

Out of turn time, surrendering or being left behind takes a player out in the middle of a duel
(`OnslaughtDuel.leave`). Nothing is undone inside the engine. The player is out of the turn rules at once; if they
were on the board, their remaining prompts are answered for them (`onslaught-leaver.js`), which ends their own turn, and
the player facing them draws when the next turn starts. If it is the other player's turn, that player finishes it with
all its phases, and the cards of the player who is out no longer activate. As after a knockout, their cards stay behind on the bench from the next
turn start, and cards that had crossed sides are banished or returned.

## Reversing the turn order

A card script calls `aux.OnslaughtReverse(e,tp)` (`onslaught-reversal.js`, Lua and driver side). The driver reverses the
turn rules when the turn ends; until then `EVENT_REVERSAL_PENDING` lets a card stop it. `EVENT_ORDER_REVERSED` follows at
the end of the turn, and `aux.OnslaughtIsReversed()` tells the direction. The Hourfae cards are the ones that use it.

## What reaches a player who is sitting out

- Nothing new: not mass destruction, not a fresh target, and their cards cannot be revived.
- A card an earlier effect targeted can still be destroyed by it (Viser Des reaching its count, Call of the Haunted
  leaving the field).
- Their destroyed monster's own effect (Sangan) waits and activates on their next own turn. It is lost if they are
  knocked out first.

## Known limits

- A card script that remembers a player _number_ (`e:SetLabel(tp)`, `s[tp]`) is not relabelled when that player moves.
  The ones in the Draft pool are rewritten in `onslaught-scripts.js`; new cards need the same check.
- A repeating effect of a benched card, such as Nightmare Wheel's damage, does not run; only its lock stays.
- While its owner sits out, an Equip Card's calculated ATK/DEF change pauses; fixed amounts stay.
- A destroyed monster's effect granted by another card, rather than printed on it, does not wait; it is lost.
- With Gradius' Option, a Union monster equipped and Gradius destroyed, the engine loops until it runs out of memory.
  The unpatched engine does the same.
