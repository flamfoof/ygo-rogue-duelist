# Technical notes

Read from the source at version 0.2.71 (commit `b430bf5`, 2026-12-29). Nothing was built or run. The project changes
quickly, so search for the function names rather than relying on positions.

## Why a mod cannot do it

- The server fixes the number of players. `roomSize` in `android/web/src/collector/collector-rules.js` returns 4 for 2v2
  rooms and 2 for every other room, and the rooms Worker uses it.
- The documented mod API has no online functions. `api.duel()` plays a local Free Duel only
  ([MODDING.md](../modding/MODDING.md)).
- Mod packs, cards, duelists and modes do not reach Draft Duels yet.

A mod could still show whose turn it is and keep score for rooms made by hand.

## How online play works

- Rooms run on Cloudflare Workers with Durable Objects (`multiplayer/cloudflare/`).
- Each client runs the full duel engine. Players exchange only their choices, and every client replays them from the same
  decks and seed.
- Draft and Ultimate Collector traffic always goes through the server's `MatchHub`, which orders choices and runs the
  turn clock.
- Tag starts through the server and moves to a direct WebRTC connection between its two players when possible.

## Files a three-player Draft mode touches

| File | What assumes two sides |
|---|---|
| `multiplayer/cloudflare/collector.mjs` | Seats, `score: [0, 0]`, `finishDuel`, `startPicking`, winner as `1 - loser` |
| `multiplayer/cloudflare/hub.mjs` | `MatchHub` seats, turn clock, result votes, disconnects |
| `android/web/src/collector/collector-rules.js` | `roomSize`, `teamOf`, `duelOrder`, `turnLimitWinner` |
| `android/web/src/draft/draft-ui.js` | Lobby, standings, Draft Screen, duel setup |
| `android/web/src/multiplayer/spectate-ui.js` | A seated player who is sitting out needs a spectator's view |
| `android/web/src/engine/tag-duel.js` | `flipPerspective`, per-seat views, one or two decks per team |

For 3v3 Tag, also `game/run/tag_campaign.py` and `tag-session.js`, `tag-peer.js` and `tag-ui.js` in
`android/web/src/multiplayer/`.

Existing 2v2 Draft rooms are the best example to follow. They already have four seats, a protocol version check and tests
(`multiplayer/cloudflare/draft-2v2.test.mjs`).

## The duel engine and Draft Onslaught

The game uses the WebAssembly engine from `ocgcore-wasm` 0.1.2 as published (only its JavaScript wrapper is patched), built from `edo9300/ygopro-core` at commit `8e5f4e4`
(`tools/ocgcore_package.py`).

- The engine has exactly two sides. Draft Onslaught fits because each turn has only two players.
- `field::tag_swap` changes a side's Deck, hand and Extra Deck. It does **not** change LP, field, Graveyard or banished
  cards.
- Draft Onslaught needs a full swap: all of the above plus continuous effects, counters, equips, once-per-turn limits and
  relic scripts. The frozen player's effects must stop and later resume correctly. **This is the main risk.**
- This means building a custom WebAssembly engine. The engine is under the AGPL, unlike the game's own CC0 code, so check
  its terms before publishing a modified version.
- First turn: `engine.js` creates duels in Master Rule 1 or 2 mode. Both include `DUEL_1ST_TURN_DRAW`, so the first
  player draws. The engine blocks attacks only on turn 1; turn 2 needs an added duel rule.

### Effects that outlast the swap

A frozen player's effects are not all switched off, which makes the swap harder:

- Whole-field effects (Swords of Revealing Light, Gravity Bind) do switch off with their player, which is the simple case.
- Locks on another player's monster stay on. Cards such as Nightmare Wheel apply the lock from their own place on the
  field, so the engine needs an exception that keeps a frozen card's lock on its target.
- Effects placed on a player, such as a skipped Draw Phase, belong to that player and must move in and out with them.

### Cards that reverse the turn order

- The mode's own turn-order code decides who acts next, so the cards only need to tell it to reverse at the end of the turn.
- Each needs an ID, text, a picture and a Lua script. Mod cards do not reach Draft Duels yet, so these belong to the
  mode's own files, and the draft pool must offer them only in this mode.

### Existing online rules to reuse

Read from `multiplayer/cloudflare/hub.mjs` and `collector-rules.js`:

- Turn clock `TURN_TIME`: 3 minutes. It is a constant, so an adjustable clock needs a new room setting.
- Reconnecting works today. `DROP_GRACE` makes drops under 20 seconds free, and `DISCONNECT_ALLOWANCE` gives each player 5
  minutes offline per match. Hosts can already choose 10 or 15 minutes.
- Turn limits are fixed choices (`TURN_LIMITS`: 20, 30 or 40), so 66 and custom values must be added.
- 2v2 Draft already offers 5 relics and 5 packs per Draft Screen (`relicOffer`, `packOffer`).
- The watching player's view is close to today's spectator view, which already hides hands and face-down cards. It needs a
  choice of seat.

### The shop setting

- Shop, price and coin rules are Python and run on a player's device: `game/run/campaign_expansion.py`,
  `shop_rewards.py`, `pack_prices.py` and `duel_rewards.py`. Draft pools and picks are decided by the server, in
  JavaScript (`collector.mjs`).
- Start from the solo shop, not Tag's. `tag_campaign.py` adds a shared wallet and makes both partners confirm each purchase,
  which this mode does not need.
- Suggested: each device runs its own shop and reports purchases to the server, which keeps coins, cards and relics. A
  modified client could cheat, which is acceptable between friends but not in public rooms.
- `duel_rewards.score` pays only the winner of a duel and includes the slow-duel penalty (`pace_penalty`), so this mode
  needs its own coin rule. The milestones are in `RULES`, and `VICTORY_ONLY` lists those that need a win. Events must be
  recorded for each of the three players, not only for one side of the duel.

### Cursed relics

- Their keys start with `cursed_`. Draft rooms offered them from 2026-11-13 until 2026-12-23, so their duel effects have
  already worked online between two players.
- Two filters now remove them: `shadow` in `game/relics/draft_relics.py`, and `isShadowRelic` in
  `multiplayer/cloudflare/draft-pool.mjs`. This mode needs a separate list instead of lifting the filters, so normal Draft
  rooms stay unchanged.
- `PVP_BANNED` in `draft_relics.py` holds Zombie's Bargain.
- The midpoint reward needs a version of each relic without its drawback. The bonus and drawback are not known to be
  separate in the code, so check each relic before promising it. This is the largest part of the setting.
- Curses exist only in runs against the CPU; Draft Duels have none. Hexes therefore need curse effects that work on a human
  player in an online room.

### Playing on and changed cards

- Draft rooms already have a vote to play on after a match (`continueVotes` in `collector.mjs`). It raises the target from
  3 to 6 to 9 wins; this mode resets the points instead.
- Final Countdown needs its own script and card text in this mode. The official script stops at 20 and expires after 21
  turns, so both numbers must change.
- Keep changed cards in one list (card, original value, new value, tooltip). The red text and tooltips can then be built
  from it in every language, instead of editing each card text by hand.

### Saving a session

- The server already keeps what a save needs: `DraftRegistry` stores players, cards, relics and points, and `MatchHub` stores
  every choice of the current duel. A client that reconnects replays them to reach the same position.
- `prune` in `collector.mjs` deletes unfinished Draft rooms after 48 hours without activity. Saved sessions need a longer
  limit and a mark that protects them.
- A duel can only be replayed on the game version it was played on, and rooms already refuse other versions. A saved session
  must be allowed to move to a new version by restarting the current duel.
- Seats belong to the device that joined. Giving a seat to a new device needs a new, confirmed step.

### Ban and limit shop

- The server holds every player's Deck and already checks Decks against the limit of three copies, so it can choose the
  offers and enforce the lists.
- The lists belong to the room, so they are saved with the session.

### Recap menu

- The log is built in `android/web/src/engine/engine.js` (`addLog`) and `duel.js`, and drawn by
  `android/web/src/duel/duel-log-ui.js`.
- `LOG_LINES` in `engine.js` keeps 70 lines. The CPU viewer already keeps 1500 (`MAX_LOG_LINES` in `cpu-viewer.js`).
- Lines are plain English text starting with "You" or "Opponent", and `LOG_SIDES` in `tag-duel.js` swaps those words for the
  other seat. That cannot name three players. Store each entry as data instead (turn, kind, player, cards, amount) and
  write the text when it is shown. Filters and totals then come from the same data.
- Each client runs the duel itself, so the recap needs no server storage. A client that reconnects rebuilds it by replaying
  the duel.

### Turn counters

Pausing counters looks possible without rewriting cards. This comes from reading scripts, not from running them.

- Swords of Revealing Light, Final Countdown and Destiny Board count through End Phase or end-of-turn effects. If a frozen
  player's effects are truly off, those counters pause by themselves.
- The engine also has its own expiry timers (`reset_count` in `effect::reset`). They must pause too, or an effect could
  expire early.
- 20 cards found in the Draft card list read the overall turn number (`Duel.GetTurnCount()`), for example Vampire Lord
  and Solomon's Lawbook. All 20 only check whether it is still the same turn, so frozen turns do not affect them. The
  search covered Project Ignis's official scripts, not this repository's changed scripts, relics or randomized cards.

### First prototype

A useful first prototype swaps one full player state out and back with no visible change to the duel. Test it with equip
cards, continuous traps, stolen monsters, face-down cards, and a trap that locks a monster on the frozen player's field.

## Hosting

Official servers check a build signature that only the developer can create, so there are two routes:

1. **The developer accepts the mode.** No hosting needed.
2. **Self-host.** Follow [SELF-HOSTING.md](../../SELF-HOSTING.md): deploy the Workers without `BUILD_PUBLIC_KEY`, set the
   addresses in `multiplayer-config.json`, rebuild, and put the web build on any static host. Everyone must play from
   that build.

`npx wrangler dev` runs the rooms Worker locally for testing.

Only the rooms Worker and the website are needed. The replay and statistics Workers are optional.

### Cost

From Cloudflare's pricing pages on 2026-12-29. Real usage has not been measured, but a few friends should stay far below the
free limits.

| Part | Free plan | Paid plan |
|---|---|---|
| Worker requests | 100,000 a day | From $5 a month, with 10 million a month included |
| Durable Object requests | 100,000 a day | 1 million a month included |
| Durable Object storage | 5 GB in total | 5 GB included |
| Website (Cloudflare Pages) | 20,000 files, each up to 25 MiB; the web build has about 4,200 | More files |
| TURN relay, only for Tag on strict networks | Optional | $0.05 per GB |

- On the free plan, reaching a limit stops online play until 00:00 UTC. It never creates a bill.
- The paid plan charges for extra use. Keep `DAILY_REQUEST_CAP` and the `METER` binding there.

### Moving players' saves

Each player moves their own save: **Export save** in the official game's Settings, then **Import save backup** in the
self-hosted version. This has not been tried between two different builds.

| Data | Moves |
|---|---|
| Characters, unlocks, achievements and runs | Yes, in the save file |
| Cloud save codes | No, those backups stay on the official server |
| Ultimate Collector | No, the official server decides its matches and rankings |
| Active rooms | No |

- The import is a copy. Progress in one version does not reach the other.
- The file can contain Ultimate Collector login data, so players should keep it private.
- A save from a newer official version may not load properly in an older self-hosted one.
- Do not ask for other players' data from the official server. It is private to them.

## Keeping up with official updates

The project published 15 releases between 2026-12-11 and 2026-12-28, and the online files change often. To limit merge
conflicts:

- Put new modes in their own files, with small hooks in the existing ones.
- Merge every few weeks instead of after every release.
- Add automated three-player tests. New upstream code may merge cleanly and still assume two players.
- After each merge, run the tests, rebuild, redeploy changed Workers and republish the game.
