# Card and relic ideas for Draft Onslaught

Ideas to choose from, for cards and relics that exist only in [Draft Onslaught](draft-onslaught.md). **All of them are
suggestions**, with placeholder names and numbers. Only the reversing Spell and Trap and the wish for more cards like them are
decided.

## Turn-order effects

Each card uses one of these effects. Examples use Pairs, with the change made on turn 8 (B v A). Without it, turns 9 to 12
are C v A, A v C, B v C, C v B.

| Effect | What it does | Turns 9 to 12 |
|---|---|---|
| Reverse | The acting order flips from the next turn | A v C, C v A, B v A, A v B |
| Redirect | The next player must attack this turn's player instead | **C v B**, A v C, B v C, C v B |
| Encore | The same two players fight one more pair of turns, and the third waits | A v B, B v A, C v A, A v C |
| Challenge | You choose which opponent you face on your next turn | The order stays; only your target changes |

In simulations of Reverse, Redirect and Encore, nobody acts twice in a row or loses a turn. The longest wait is 3 turns after
one Reverse and 4 after one Encore.

**Redirect answers the double attack in Pairs:** A is attacked on turn 8 and sends C's attack on turn 9 back to B.

### Shared rules

- Usable from turn 3. With two players left, the card draws 1 card instead.
- Two Reverses in one turn cancel out. Otherwise the latest effect in a turn replaces earlier ones.
- Up to 3 turn-order cards per Deck, one copy of each.
- No extra turns and no skipped turns. They would break the equal number of turns that keeps the mode fair.

## Monsters

| Name | Stats | Effect |
|---|---|---|
| Clockwork Turncoat | Level 3, Machine, EARTH, 800/1500, Flip | FLIP: Reverse. Set it, and an attacker may trigger it |
| Carousel Knight | Level 4, Warrior, WIND, 1600/1000 | When it destroys a monster by battle: you can Reverse |
| Grudge Bearer | Level 4, Fiend, DARK, 1500/1200 | When it is destroyed by an opponent's card: Challenge that opponent. If you face them on your next turn, your monsters gain 300 ATK that turn |
| Hourglass Warden | Level 6, Spellcaster, LIGHT, 2200/1800 | Once while face-up, during your Main Phase: Challenge |
| Roulette Imp | Level 2, Fiend, FIRE, 600/600 | When Normal Summoned, roll a die. 1-2: Reverse. 3-4: Challenge. 5: Encore. 6: destroy this card |

## Spells and Traps

| Name | Type | Effect |
|---|---|---|
| Turnabout Decree | Normal Spell | Reverse |
| Turnabout Snare | Normal Trap | Reverse |
| Changing of the Guard | Normal Trap | During an opponent's turn: Redirect |
| Public Challenge | Quick-Play Spell | Challenge, and both players draw 1 card when that turn starts |
| Duelist's Encore | Normal Spell | On the second turn of a pair: Encore. Once per game for each player. Pairs only |

## Relics

For the [ban and limit shop](draft-onslaught.md#ban-and-limit-shop), only when the shop setting is on:

| Name | Effect |
|---|---|
| Censor's Stamp | Your ban and limit offers show 5 cards instead of 3 |
| Little Black Book | Your offers show whose Deck each card is in |
| Lobbyist's Purse | Bans, limits and removals cost you 25% less |
| Loophole | Your Deck can hold 1 copy of one banned card, chosen before each game |
| Diplomatic Immunity | Once per match, the first ban on a card in your Deck becomes a limit to 1 copy |

For the turn order:

| Name | Effect |
|---|---|
| Pocket Metronome | Once per game, at your End Phase: you can Reverse |
| Heavy Anchor | The turn order cannot be changed during turns when you are on the board |
| Bracing Stance | When a second opponent attacks you back to back, your monsters gain 500 DEF for that turn |

## Suggested first set

Start small and add more once these are fun:

1. **Turnabout Decree** and **Turnabout Snare**, already planned.
2. **Changing of the Guard**, because it gives players an answer to the double attack.
3. **Clockwork Turncoat**, the simplest monster.
4. **Censor's Stamp**, once the ban and limit shop exists.

## Building them

- Reverse, Redirect, Encore and Challenge belong to the mode's turn-order code. Each card only has to ask for one of them, so
  new cards are cheap once the four effects exist.
- Each card needs an ID, text, a picture, a script and a place in the draft packs and shop.
- Roulette Imp and Hourglass Warden need a choice or die roll that all three clients agree on, as other cards already do.
