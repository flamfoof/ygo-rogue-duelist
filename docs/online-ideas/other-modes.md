# Other three-player modes

Two related ideas, both separate from [Draft Onslaught](draft-onslaught.md). Neither has been built or tested.

## Rotating 1v1v1 Draft

Three players share a Draft room and play normal 1v1 duels in turn while the third spectates.

| Duel | Players | Spectating |
|---|---|---|
| 1 | A v B | C |
| 2 | B v C | A |
| 3 | A v C | B |

**Suggested win rule:** winning both of your duels in a cycle wins the match. At one win each, play another full cycle.

"First to 2 wins" is unfair here. At 1-1-1, the next duel is A v B, so one of them wins the match and C is out without
playing. How drawn duels count is still open.

- **For:** the duel engine stays unchanged, and Draft rooms, 2v2 seats, relics and spectating already exist.
- **Against:** one player sits out every duel. Draft Onslaught was proposed to fix this.

## 3 players vs 3 AI in Tag Duels

Turns alternate between the teams and rotate through each team's duelists. As in Tag Duels today, each duelist has their
own hand, Deck and Extra Deck, while the team shares LP, field and Graveyard.

- The engine's code accepts more than two duelists per side and rotates through them. This has not been run in the game.
- The client requires exactly two decks per team, and the Tag campaign requires exactly two players. The shop, trades,
  rewards, bosses and final duel all assume one partner.
- Tag networking links exactly two players. Three would need all traffic to go through the server.
- AI decks, coins and rewards would need new balancing.

Build a single 3v3 duel first, and a full three-player Tag run only if that works well. The run's final duel could reuse
one of the 1v1v1 formats.

## Effort compared

| Mode | Duel engine | Server rooms | Screens | Overall |
|---|---|---|---|---|
| Rotating 1v1v1 Draft | Unchanged | Three seats, rotation, scoring | Lobby, scoreboard | Medium |
| Single 3v3 duel vs AI | Probably unchanged | Three seats | Tag screens | Medium to hard |
| Draft Onslaught | Modified | Three seats, elimination, turn order | Third player's state, frozen view | Hard |
| Full three-player Tag run | Probably unchanged | Three seats | Most Tag screens, plus campaign rules | Hard |
