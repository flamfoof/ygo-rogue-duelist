# Draft Onslaught

Three players draft as in Draft Duels, then fight in one shared session. Status labels are explained in
[README.md](README.md).

## Rules

| Rule | Status |
|---|---|
| Three players, each with their own LP, hand, Deck, Extra Deck, field, Graveyard and banished cards | Decided |
| Each turn is a 1v1 between the turn player and one opponent | Decided |
| At 0 LP a player is out; the other two continue as a 1v1 until one is left | Decided |
| Turn order comes from a dice roll, highest first | Decided |
| Only tied players roll again; the server rolls | Suggested |
| Turn table: fixed Order 2, below | Suggested, untested |
| Nobody can attack on turns 1 and 2 | Suggested, untested |
| The player sitting out is frozen: no cards, effects or damage in either direction | Suggested |
| "Opponent" on a card means the player currently faced | Suggested |
| Instant wins (Exodia, Destiny Board) eliminate only the current opponent | Suggested |
| An eliminated player's cards leave every field | Suggested |
| Eliminating a player gives a reward, such as 1 draw or 1000 LP | Suggested, untested |
| A turn limit ends the game; the player with the most LP wins | Suggested, untested |

## Turn order (fixed Order 2)

A, B and C are the players in dice order. The turn player is named first.

| Turn | Fight | Sitting out |
|---|---|---|
| 1 | A v B | C |
| 2 | B v A | C |
| 3 | C v A | B |
| 4 | A v C | B |
| 5 | B v C | A |
| 6 | C v B | A |

Then it repeats from turn 1. The acting order is always A, B, C.

- Everyone waits exactly two turns between their own turns.
- In every six turns, each player acts twice, defends twice and sits out twice.
- When a player is eliminated, skip them and keep the order. Nobody gets two turns in a row.

### First turns

| Player | Turn | Attack | Draw |
|---|---|---|---|
| A | 1 | No | Open question, see below |
| B | 2 | No | Yes |
| C | 3 | Yes | Yes |

Turn 2 needs the no-attack rule too. Without it, A is attacked on turns 2 and 3 before ever attacking. With it, attacks
made and taken are equal through turn 6: A 1, B 1, C 2.

## Orders considered

| Order | Good | Bad |
|---|---|---|
| **Fixed Order 2** (above) | Even waits; both opponents fought in both directions; opponents change every two turns | Attacks come in bursts: attacked twice in a row, then not at all before the following turn |
| **Order 1**, the backup: A v B, B v C, C v A | Steady pressure: attacked exactly once between own turns | You never attack the player who attacks you; opponents change every turn |
| **Original Order 2**: A v B, B v A, C v B, B v C, C v A, A v C, B v A, A v B, ... | One no-attack turn is enough to stop attacks on a player with no setup | Waits of 1 to 4 turns; A is attacked on turns 2 and 5 before acting again on turn 6 |

Order 1 also needs no attacks on turns 1 and 2.

## Weak points to watch

- **Burst damage.** The second attack in a row may finish a weakened player too easily. Possible fix: that player draws 1
  card when a second opponent attacks them back to back.
- **The third player profits.** After A spends cards to eliminate B, C faces a weakened A. The elimination reward is meant
  to offset this.
- **Stalling.** Defending while the others fight is strong, so the turn limit matters.
- **C's start.** C attacks first with a full turn, but is then attacked twice before acting again.
- **Early elimination.** The first player out has to wait or spectate.

## Open questions

1. Does A draw on turn 1? The design assumed no, but **the game currently lets the first player draw**
   ([technical-notes.md](technical-notes.md)). Keeping that is simpler and may help A.
2. What is the elimination reward, and does the winner of an instant win get it too?
3. How long is the turn limit? Draft Duels offer 20, 30 or 40 turns for two players; three players need more. Who wins
   if LP is tied?
4. Is a decked-out player eliminated like one at 0 LP?
5. What happens if one effect takes two players to 0 LP at once?
6. How do cards that last across turns count? Swords of Revealing Light, Final Countdown and Destiny Board need rulings.
7. Snatch Steal and Change of Heart: does a stolen monster stay with its new controller while its owner sits out?
8. Do relics apply, and how do those that mention the opponent work?
9. One game, or a match with a new draft pick between games?
10. What happens when a player disconnects while sitting out?
