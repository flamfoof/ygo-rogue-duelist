# Draft Onslaught engine

The duel engine for Draft Onslaught's three players: ygopro-core with a third "bench" slot (`ygopro-core.patch`).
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

The patch adds only what three players need, so the unpatched sources built this way are byte for byte the published
`ocgcore.sync.wasm` of ocgcore-wasm 0.1.2.

## Check

- `npx vitest run tests/js/onslaught` - rules, the swap-out-and-back case and each rotation case. The engine tests
  skip if the engine is not built.
- `node tools/onslaught_engine/compare_builds.mjs android/web/vendor/onslaught/ocgcore.sync.wasm` - ordinary
  two-player duels still give the published engine's messages (card and player hints may come in another order).
- `node tools/onslaught_engine/simulate.mjs 1000` - random three-player duels in both turn orders.

The debug build is larger and needs its own JavaScript: to use it, copy `ENGINE_DIR/debug/ocgcore.sync.mjs` over the
`ocgcore.sync-*.js` file of a copy of `android/web/vendor/package/dist` and set `globalThis.window = globalThis`.

## How it works

- `bench.cpp`: changing who fights swaps one side with the bench and relabels every player number; the player who
  stays is untouched. A benched card's effects apply only to cards it targets or equips, its turn counters and timers
  pause, and effects resolving from cards still in play cannot affect it.
- The client drives it through `android/web/src/onslaught/onslaught-duel.js`, which plans each change from the turn
  rules and passes it to the engine with `Debug.Rotate`.

## Known limits

- A card script that remembers a player _number_ (`e:SetLabel(tp)`, `s[tp]`) is not relabelled when that player moves.
- A repeating effect of a benched card, such as Nightmare Wheel's damage, does not run; only its lock stays.
- While its owner sits out, an Equip Card's calculated ATK/DEF change pauses; fixed amounts stay.
- A scheduled effect that comes due on a benched card (Viser Des) is lost, not postponed.
- A stolen monster that dies lands in its sitting-out owner's Graveyard, and Time Machine can still bring it back.
