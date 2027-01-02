# Tag Duels for three players

Three players fight three AI duelists as a team, as a new room size. Two-player Tag stays as it is. Nothing here has been
built or tested; status labels are explained in [README.md](README.md).

## Turn order

**Decided:** the teams alternate and rotate through their duelists: player 1, AI, player 2, AI, player 3, AI, then player 1
again. Each player acts once every 6 turns, compared with every 4 turns in two-player Tag.

In Tag, a team changes its duelist at the start of its own turn. The defender is whoever acted last for the other team:

| Turn | Fight |
|---|---|
| 1 | Player 1 v AI 1 |
| 2 | AI 2 v Player 1 |
| 3 | Player 2 v AI 2 |
| 4 | AI 3 v Player 2 |
| 5 | Player 3 v AI 3 |
| 6 | AI 1 v Player 3 |

This comes from the engine's code (`tag_swap`): nobody changes on turn 1, so the second AI acts on turn 2. If the AI goes
first, the two sides trade places in the table.

### Turn display

**Decided:** the top of the screen always shows the current fight and the next one, as in
[Draft Onslaught](draft-onslaught.md#turn-display):

```
Current: Player 1 vs AI 1
Next:    AI 2 vs Player 1
```

Suggested:

- Show character names (decided), with the players in their P1, P2 and P3 colors and the AI in one neutral color. Add the
  player number if two players chose the same character.
- Mark your own name with "You", so everyone sees how soon they play.
- The [recap menu](draft-onslaught.md#recap-menu) works here too. It matters more in this mode, because the wait is longer.
- Read it from the duel itself instead of a fixed table. The client already tracks each team's active duelist
  (`activeSeats` in `tag-duel.js`).
- Two-player Tag can use the same display, with four turns before it repeats. Like the shop colors, this is a small change
  that could be offered to the developer on its own.

## Rules

| Rule | Two players today | Three players | Status |
|---|---|---|---|
| Team LP, on both sides | 8000; your team has 4000 from Challenge Level 4 | 12000; your team has 6000 from Level 4 | 12000 decided, 6000 suggested |
| Hands and Decks | Each duelist has their own | The same | Suggested |
| Field and Graveyard | Shared by the team | The same | Suggested |
| Opponents | One per player | The same; each player gets rewards from their own opponent | Suggested |
| Boss curses | The curses of both bosses together | Three bosses, each with its full set of curses, all active together | Decided |
| Relics | Shared by the team | The same, so a run starts with three | Suggested |
| Trading cards | Yes | **No trading** | Decided |
| Slow-duel coin penalty | Starts after turn 10 | Starts after turn 15 | Suggested |
| Victory coin bonus | 25% | 50% | Suggested |
| Packs in each shop | 5 | 7 | Suggested |
| Final Countdown | 20 turns | 30 turns, in red with a tooltip | Suggested |
| Final duel | 1v1 between the partners | One game of [Draft Onslaught](draft-onslaught.md) with the run's decks | Suggested |

### Boss curses

Each boss brings 1 curse at the first boss duel, 2 at the second and 3 at the third. With one set per player:

| Boss duel | Solo | Two players | Three players |
|---|---|---|---|
| First | 1 | 2 | 3 |
| Second | 2 | 4 | 6 |
| Third | 3 | 6 | **9** |

From Challenge Level 6, each boss brings 1 curse and they last for the rest of the run, which gives the same totals. Each
Endless loop adds 3 curses per boss. Repeats of curses that do not stack count once, so the real number can be lower.

Suggested: the Time Limit curse gives the bosses a Final Countdown, so it should need 30 turns here too.

**Decided:** test the third boss first. If nine curses make it unwinnable, limit the total to 6.

## Shop

**Decided:** every selected item shows clearly who selected it, with an outline in that player's color and their player
number.

Suggested look:

| Player | Outline | Badge |
|---|---|---|
| Player 1 | Blue `#4da3ff` | P1 |
| Player 2 | Orange `#ffb02e` | P2 |
| Player 3 | Pink `#ff6fcf` | P3 |

- The badge sits in a corner of the item, so the choice never depends on color alone. Your own reads "P2 · You".
- Hovering over the item, or tapping it on a phone, shows the player's character name.
- The total is split by player in the same colors, for example: P1 45, P2 30, P3 0, together 75 of 120 coins.
- The same colors mark each player in the opponent choice, the duel and the chat.
- One item can still be selected by only one player, as today.

**Why it is unclear today:** your own selection uses the accent color of the current Duel Look, and a teammate's uses
`#7fe0f0`. In the default Look both are light blue (`#bcdff6`), and in Kaiba Hologram and Pixel Art they are closer still.
Player colors should therefore stay the same in every Look, for your own selections too.

A teammate's selection already has a small portrait badge with their name (`tag-cart-badge` in `tag-ui.js`). The player
number can be added to it, and your own selections need one too.

Two-player Tag would benefit from the same change. It is small, needs no server or engine work, and could be offered to the
developer on its own.

Agreeing on purchases (suggested):

- The team shares one wallet.
- **Decided:** all three players must press Buy. Then everyone's selected items are bought together.
- Rerolling and moving on to the next duel also need all three, as both partners must agree today.
- Show who has pressed the button with the same P1, P2 and P3 colors, so it is clear who the team is waiting for.

## Disconnects and saving

**Decided:** the CPU can take over for a player who drops out. If the host drops out, the run is paused and saved.

**Decided:** if a player is missing when the next duel starts, the CPU takes over for them automatically, without a vote.

Suggested:

- During a duel, it pauses first. After 5 minutes, the other two can vote to let the CPU play.
- Between duels, the CPU keeps that player's Deck as it is and buys nothing.
- The host continues the saved run later with the same players. Tag already has three save slots on the host's device, so
  this mostly exists; the slots must learn about a third player.
- The player takes their seat back at the start of their next turn after reconnecting.

## What has to change

- `android/web/src/engine/tag-duel.js` requires exactly two decks per team.
- `game/run/tag_campaign.py` requires exactly two players, and uses "the other player" throughout for the shop, bosses,
  rewards and saves. Leaving out trading removes one of those parts.
- `android/web/src/multiplayer/tag-peer.js` links two players directly. Three players need all traffic to go through the
  server.
- `multiplayer/cloudflare/registry.mjs` and `TagHub` in `hub.mjs` hold two seats.
- `tag_slots` in `game/core/storage.py` shows only saves with exactly two players.
- Shop outlines: `.shop-product.chosen` and `.shop-product.teammate-pick` in `android/web/styles/mobile/`, and the item tiles
  in `tag-ui.js`.

The duel engine's code accepts more than two duelists per side and rotates through them, but this has not been run in the
game.

## Build order

1. One 3v3 duel with chosen decks, without a run. Check that it is fun and that the AI copes.
2. The three-player shop and rewards.
3. A full run with bosses and saves.
4. The Draft Onslaught final duel, once that mode exists.

## Open questions

1. Do three shared relics make early duels too easy?
2. Do five shared monster zones feel too tight for three players?

## Four players, and opponents that grow stronger

**Decided (2027-01-01):** Tag Duels can be hosted for 2, 3 or 4 players. Teams of three and four (not two) face:

- **More LP every duel.** Opponents start at the team's LP (12000 for three, 16000 for four) and gain 800 more with every
  duel of the run. Suggested numbers.
- **Random relics.** One more every 2 duels: 1 from duel 2, 2 from duel 4, 3 from duel 6.
- **Bosses** (duels 3, 6 and 9) keep their own relics and always get 3 random ones on top.
- None of these relics on easy mode or the relic-free level.

## Additional Field Spaces

The host chooses 0 to 3 added columns. Both sides get that many more Monster Zones and Spell & Trap Zones in every duel
of the room. The choice is saved with the run.

- The CPU mostly plans with five columns. It fills added Spell & Trap Zones more often than added Monster Zones.
- Cards that name a fixed zone do not know the added ones. Zone-locking effects cannot lock the third added Monster Zone.
