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
| Cards that count turns pause while the player who used them sits out | Decided |
| "Opponent" on a card means the player currently faced | Suggested |
| Instant wins (Exodia, Destiny Board) eliminate only the current opponent | Suggested |
| An eliminated player's cards leave every field | Suggested |
| Eliminating a player gives a reward, such as 1 draw or 1000 LP | Suggested, untested |
| A turn limit ends the game; the player with the most LP wins, with sudden death on a tie | Suggested, untested |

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
| A | 1 | No | Yes (suggested, see open questions) |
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

## Card rulings

### Cards that count turns

**Decided:** a card's counter goes up only on turns when the player who used it is on the board. It pauses while that
player sits out.

Each player is on the board for 4 of every 6 turns. If A uses these cards on turn 1:

| Card | Counts | Result |
|---|---|---|
| Swords of Revealing Light | 3 opponent turns | Covers turns 2, 3 and 8, then ends: 3 attacking turns stopped, as in a normal duel |
| Final Countdown | 20 turns | Finishes on turn 28 instead of 20 and eliminates the player A faces then (C) |

- Either opponent's turn counts, whoever the card was first used against.
- Destiny Board adds a letter at an opponent's End Phase, so it advances only while its owner is defending.
- Final Countdown is harder to stop, because each opponent gets about 5 turns to respond instead of 10. Watch this in
  playtests.
- The screen should mark a counter as paused while its player sits out.
- With two players left, nobody sits out and cards count as normal.

### Other rulings

| Situation | Ruling | Status |
|---|---|---|
| Stolen monsters (Snatch Steal) | Stay with the new controller, frozen or not. They leave if their owner is eliminated | Suggested |
| Cards that lock another player's monster (Spellbinding Circle, Nightmare Wheel, Shadow Spell) | The lock lifts while the card's controller sits out and returns with them. If the monster is gone by then, the usual rules for a lost target apply | Suggested, untested |
| Effects placed on a player ("skip your next Draw Phase": Yata-Garasu, Time Seal) | Follow that player to their next turn, whoever they face | Suggested |
| "Both players" and "all monsters" | Mean only the two players on the board | Suggested |

## Open questions

Each has a suggested answer to start testing with.

| Question | Suggested answer |
|---|---|
| Does A draw on turn 1? | Yes. The game already lets the first player draw ([technical-notes.md](technical-notes.md)), and A has the weakest start |
| Is a decked-out player eliminated? | Yes, as at 0 LP |
| What if two players reach 0 LP at once? | Both are out and the third player wins. If only two were left, the game is a draw |
| What if LP is tied at the turn limit? | Sudden death: the next LP change decides it |
| Who gets the elimination reward? | The player facing the one who was eliminated, whatever the cause. Nobody, if a player leaves while sitting out |
| Are relics on? | Off for the first tests, to judge the turn system alone |
| One game or a match? | One game per draft in the first version |

Still without an answer:

1. How long is the turn limit? Draft Duels offer 20, 30 or 40 turns for two players. The playtest starts at 45.
2. What can the player sitting out see? Public cards only, as spectators do today, is the safe choice.
3. What stops two friends from teaming up against the third? They can hold back attacks on each other. This matters most
   in matches with strangers.
4. What happens when a player disconnects, and does the time run while they sit out?
5. How long may a turn take? Two people wait on every slow turn.
6. How are the draft picks shared between three players, and which cards need banning?
7. How do relics that mention the opponent work, once relics are on?
