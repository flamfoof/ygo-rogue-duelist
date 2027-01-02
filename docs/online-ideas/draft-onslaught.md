# Draft Onslaught

Three friends draft as in Draft Duels, then fight in one shared session. The mode is meant for private rooms, so teaming up
is allowed. Status labels are explained in [README.md](README.md).

## Rules

| Rule | Status |
|---|---|
| Three players, each with their own LP, hand, Deck, Extra Deck, field, Graveyard and banished cards | Decided |
| Each turn is a 1v1 between the turn player and one opponent | Decided |
| At 0 LP a player is out; the other two continue as a 1v1 until one is left | Decided |
| Turn order comes from a dice roll, highest first | Decided |
| Only tied players roll again; the server rolls | Suggested |
| The turn order is a room setting with two choices, below | Decided |
| Nobody can attack on turns 1 and 2 | Suggested, untested |
| The player sitting out is frozen: no cards, effects or damage in either direction, except locks already placed on a monster | Suggested |
| Effects aimed at a specific card or player last through every rotation; whole-field and passive effects work only while their user is on the board | Decided |
| Cards that count turns pause while the player who used them sits out | Decided |
| "Opponent" on a card means the player currently faced | Suggested |
| Instant wins (Exodia, Final Countdown, Destiny Board) win the whole game at once, against everyone | Decided |
| Last Turn counts as an instant win too | Suggested |
| If Last Turn ends in a draw, both fighters are out and the third player wins | Decided |
| An eliminated player's cards leave every field | Suggested |
| When a player is eliminated, the player facing them gets a reward. Nobody gets it if a player leaves while sitting out | Decided |
| The reward is 1 draw | Suggested, untested |
| Two cards that exist only in this mode reverse the turn order | Decided |
| A turn limit of 66, adjustable, ends the game; players still in are ranked by LP | Decided |
| Sudden death if LP is tied at the limit | Suggested |

## Room settings

The host chooses these when making the room. All of them are decided.

| Setting | Choices | Default |
|---|---|---|
| Turn order | Pairs or Circle | Pairs |
| Between games | Draft picks or Shop | Draft picks |
| Cursed relics | Off or On | Off (suggested) |
| Hex a rival | Off or On (a separate setting is suggested) | Off (suggested) |
| Turn limit | Any number, best as a multiple of 6 | 66 |
| Time per turn | Adjustable | 3 minutes |

Draft Duels' own options, such as playing without relics or starting LP, can stay available.

## Turn order

**Decided:** the turn order is a room setting, so both systems can be tested. They are called Pairs (the default) and
Circle. A, B and C are the players in dice order, and the turn player is named first.

| Turn | Pairs | Sitting out | Circle | Sitting out |
|---|---|---|---|---|
| 1 | A v B | C | A v B | C |
| 2 | B v A | C | B v C | A |
| 3 | C v B | A | C v A | B |
| 4 | A v C | B | A v B | C |
| 5 | C v A | B | B v C | A |
| 6 | B v C | A | C v A | B |

Both repeat from turn 1. In both:

- **Everyone is attacked exactly once between their own turns.**
- In every six turns, each player acts twice, defends twice and sits out twice. Nobody acts twice in a row.

**Pairs** has a simple rule: the next player always attacks the player who just played. Everyone fights both opponents in both
directions. Waits are uneven: A always waits 2 turns, while B and C wait 1 or 3.

**Circle** always has a wait of 2 turns, but you always attack one player and are always attacked by the other.

**When a player is eliminated,** the survivor who did not just play goes next, and the two take turns from there. Only skipping
the eliminated player would sometimes give someone two turns in a row.

**Decided:** a knockout does not cut the turn short. If the turn player is still in, they play the whole turn, End Phase
included, and may keep attacking the defeated player. That player can no longer activate anything.

**Decided:** the dice are rolled again, and shown, before every duel of the match.

### Turn display

**Decided:** the top of the screen always shows the current fight and the next one:

```
Current: A vs B
Next:    B vs A
```

**Decided:** players are shown by their character's name, for example "Yami Yugi vs Seto Kaiba". The game has no player names
today, and this needs no new setting.

Suggested:

- Show each name in that player's color, with the attacker first. Mark your own with "You".
- If two players chose the same character, add their player number: "Yami Yugi (P1) vs Yami Yugi (P3)".
- Under it, show who is sitting out.
- When a card changes the turn order, the "Next" line changes at once with a short animation.
- Tapping the display shows the next six turns.
- Every other mode uses the same display: [three-player Tag](tag-3v3.md#turn-display) and
  [rotating Draft](other-modes.md#rotating-1v1v1-draft).

### Effect display

**Decided:** a small menu at the side of the duel shows which card is being used, because the game does not make this clear
today. It is meant for every mode, not only this one:

```
[Sangan] In Effect
```

Suggested:

- During a chain, list every card in it, newest first, and highlight the one resolving now.
- Show who activated each card and what it targets, in that player's color.
- Mark a negated card as "Negated" instead of "In Effect".
- Keep it visible while a player is choosing for that effect, and hide it when the chain ends.
- Tapping a name opens the card.

### Recap menu

**Decided:** players can open a recap at any time and scroll back through the game: effects activated, attacks, damage and so
on. Every mode can use it.

The game already has a Duel log window with turn headings, activations, summons, attacks, lost and gained LP with their
cause, dice and coins. Rows show card pictures, and tapping one opens the card. Three things are missing:

| Today | Recap menu |
|---|---|
| Keeps only the newest 70 lines | Keeps the whole game |
| Says "You" and "Opponent" | Says who, by character name and player color |
| No way to jump or filter | Filters and turn jumps |

Example:

```
Turn 9 · Joey Wheeler vs Seto Kaiba     (Yami Yugi sits out)
  Joey Wheeler Normal Summons Gearfried the Iron Knight
  Joey Wheeler attacks Battle Ox with Gearfried the Iron Knight
  Battle Ox destroyed by battle
  Seto Kaiba loses 100 LP (5200 left)
```

Suggested:

- **Since your last turn** is the first view for a player who sat out, with a line that marks where they left.
- **Filters:** All, Effects, Attacks, Damage and LP, Summons, and one button per player.
- **Turn headings** show the fight and fold together. A turn picker jumps to any turn.
- **Totals for each turn:** damage dealt, cards destroyed, LP left for each player.
- **Hidden cards stay hidden:** "drew 1 card", "Set 1 card". The recap shows only what that player was allowed to see at the
  time.
- **After the game** it stays open to all three players until the next game starts.
- **Three-player Tag** names each duelist in the same way, including the AI.

### First turns

| Player | Turn | Attack | Draw |
|---|---|---|---|
| A | 1 | No | Yes (suggested, see open questions) |
| B | 2 | No | Yes |
| C | 3 | Yes | Yes |

Circle needs the rule on both turns, because B would attack C before C's first turn. Pairs only needs it on turn 1, since
nobody is attacked before their first turn. Two turns are slightly more even: through turn 6, everyone makes as many
attacks as they take. Test Pairs both ways.

### Rejected orders

- A v B, B v A, C v B, B v C, C v A, A v C, B v A, A v B and so on: waits varied from 1 to 4 turns, and A was attacked on turns
  2 and 5 before acting again on turn 6.
- A v B, B v A, C v A, A v C, B v C, C v B: players were attacked twice in a row in one round and not at all in the next.

A computer search of every 6-turn order found the current Pairs order among the few in which everyone is attacked exactly
once between turns and meets both opponents in both directions. None of them has equal waits as well.

## Weak points to watch

- **Uneven waits (Pairs).** B and C sometimes act again after 1 turn and sometimes after 3. Watch whether this feels unfair or
  hard to follow, even with the turn display.
- **Locks in Circle.** You never meet the player who attacks you on your own turn, so their lock can only be removed during
  their turn. **Decided:** this stays. A turn reversal swaps the directions and gives the locked player their chance.
- **Yata-Garasu in Circle.** It can take nearly every draw from the same player for a whole game. In Pairs it
  can take about half. **Decided:** it stays. The
  dice change the seats each game, and players have to find an answer to it.
- **The third player profits.** After A spends cards to eliminate B, C faces a weakened A. The elimination reward is meant
  to offset this.
- **Stalling.** Defending while the others fight is strong, so the turn limit matters.
- **C's start.** C attacks first with a full turn. In both orders, C is attacked once before acting again.
- **Early elimination.** The first player out has to wait or spectate. **Decided:** they get an **Edit deck** button. The editor
  opens over the duel, counts towards the next game's minimum Deck size, and closes when the duel has a result, so that
  they see how it ended. New cards and coins still come after the duel.

## Match scoring

**Decided:** each game gives points by finishing order. The first player to reach 9 points wins the match.

| Finish | Points |
|---|---|
| 1st: last player left | 3 |
| 2nd: second player out | 2 |
| 3rd: first player out | 1 |

A match takes 3 to 5 games. If all three players are equally strong, about 82% of matches take 4. Someone who loses every
game first still scores, but nobody can reach the top without winning at least one game.

**Decided** details:

- **Ties.** Everyone who shares the top score at 9 or more wins. This happens in about 1 in 8 matches between equal
  players. After an instant win, even a three-way tie is possible, such as 9-9-9.
- **Two players out at once.** Both get 1 point and the survivor gets 3. If only two were left, both get 2.
- **Instant wins.** The winner gets 3. Both other players tie for 3rd and get 1 each, even if one was already out.
- **Turn limit.** Players still in are ranked by LP.
- **Between games.** Everyone keeps their draft pool and picks more. Last place picks first, then second, then first. The
  dice are rolled again for the turn order. Suggested: players tied for a place roll for who picks first.

### Rewards screen for three players

**Decided:** the draft pick screen between games (the default, without the shop) is redesigned for three players, because
it now shows more relics and packs: 5 of each.

Suggested:

- **One screen without scrolling** on a desktop: relics in one row of 5, packs in one row of 5 below. On phones each row
  scrolls sideways, and the next tile stays partly visible so it is clear that there is more.
- **A pick order strip at the top** with the three players in their colors: who has picked, who is picking now, who is next,
  and the pick timer.
- **Taken tiles stay in place,** dimmed, with the color and P1, P2 or P3 of the player who took them.
- **A bar at the bottom** shows your own choice, one relic and one pack, with the Confirm button. It says "Your pick" only
  when it is your turn. While you wait, you can already mark what you want; if someone takes it, the mark is removed.
- **Details:** hovering or holding a tile shows the relic's text or what is in the pack, without covering the row.
- **The last game's result** is one short line: places and points. The full table opens on request.
- Rooms without relics show only the packs, larger.
- 1v1 and 2v2 Draft Duels keep today's screen for now. The new layout should take the number of offers and players from the
  room, so they can use it later.

### Playing on

**Decided:** after a match is won, the players can continue. Everyone's points go back to 0, and they keep their relics and
cards.

- Everyone must agree to continue, as in Draft Duels today. Otherwise the session ends.
- Coins are kept too in the shop setting.
- Suggested: the usual draft picks or shop come before the next game, and the lobby shows how many matches each player has
  won.

Points for 2nd place reward surviving, so watch whether players defend for 2nd instead of trying to win.

## Card rulings

### Cards that count turns

**Decided:** a card's counter goes up only on turns when the player who used it is on the board. It pauses while that
player sits out.

Each player is on the board for 4 of every 6 turns. If A uses these cards on turn 1 in Pairs:

| Card | Counts | Result |
|---|---|---|
| Swords of Revealing Light | 3 opponent turns | Covers turns 2, 5 and 8, then ends: 3 attacking turns stopped, as in a normal duel |
| Final Countdown | 30 turns in this mode, instead of 20 (decided) | Finishes on turn 44 and wins the whole game |

- Either opponent's turn counts, whoever the card was first used against.
- Whole-field effects stop together with their counters. Players only have to track the two boards they can see.
- Destiny Board adds a letter at an opponent's End Phase, so it advances only while its owner is defending.
- **Final Countdown scales with the number of players**, because it beats both opponents at once. The opponents get 15
  turns between them to respond. In Circle it finishes on turn 45. Used after turn 22 or so, it cannot finish before the
  66-turn limit unless someone is eliminated.
- **Decided:** the 30 turns count only while its user is on the board. It needs only 20 turns if just two players are left
  when it is used.
- The screen should mark a counter as paused while its player sits out.
- With two players left, nobody sits out and cards count as normal.

### Cards changed for three players

**Decided:** when a card's numbers are changed for this mode, the changed part of its text is shown in red. Hovering over it
opens a tooltip.

| Card | Normal | Draft Onslaught | Tooltip (suggested) |
|---|---|---|---|
| Final Countdown | 20 turns | 30 turns | "Changed for 3 players. Normally 20 turns." |

Also decided:

- On phones, tapping the red text opens the tooltip, since there is no hover.
- Underline the red text too, so it does not rely on color alone.
- Show it wherever the card text can be read: duel, deck editor, draft picks and shop.

Add every changed card to this table, so the game and the notes stay in step.

### Other rulings

| Situation | Ruling | Status |
|---|---|---|
| Stolen monsters (Snatch Steal) | Stay with the new controller through every rotation, for as long as the card says | Decided |
| A stolen monster whose owner is eliminated | Leaves the field | Suggested |
| Cards that lock another player's monster or Set cards (Spellbinding Circle, Nightmare Wheel, Xing Zhen Hu) | The lock stays on through every rotation, even while its controller sits out, until the card is negated or removed | Decided |
| The player who placed a lock is eliminated | The lock ends at once | Decided |
| Showing such a lock | The locked monster is marked with the card and the player locking it, since that board may be off screen | Suggested |
| Removing such a lock | Only on turns when both players are on the board, because a frozen player's cards cannot be touched | Decided |
| Repeating damage from such a lock (Nightmare Wheel) | Hits only the locked monster's controller, and only when they are on the board | Decided |
| Other cards used on one player's monster | Keep dealing with that player, not with whoever is faced now | Decided |
| Snatch Steal and Brain Jacker: LP for the opponent | Only the player the monster was taken from gains the LP | Decided |
| Blast Sphere | Destroys the monster and deals its damage in the Standby Phase of that monster's controller's own next turn | Decided |
| A delayed effect that already chose its target (Viser Des) | Happens when its count is complete, even if the target's controller is sitting out. The card is destroyed off screen | Decided |
| A card destroyed off screen has its own effect (Sangan) | The effect waits, then activates at the start of its owner's next turn | Decided |
| Cards that affect a whole field (Swords of Revealing Light, Gravity Bind) | Work only while the player who used them is on the board, against whoever they face. They do nothing between the other two | Decided |
| Effects placed on a player ("skip your next Draw Phase": Yata-Garasu, Time Seal) | Follow that player to their next turn, whoever they face. They never pass to someone else | Decided |
| "Both players" and "all monsters" | Mean only the two players on the board | Suggested |

## Cards that reverse the turn order

**Decided:** the mode adds one Spell and one Trap that reverse the turn order. They exist only in this mode. The names and
details below are suggestions.

| | Turnabout Decree | Turnabout Snare |
|---|---|---|
| Type | Normal Spell | Normal Trap |
| Used by | The turn player | The player being attacked |
| Effect | At the end of this turn, reverse the turn order | The same |
| With two players left | Draw 1 card instead | The same |

**How a reversal works.** The two players who are not taking the current turn trade places in the turn order for the rest of
the game. The one who was due next now goes later, and the other one goes next. This works the same way in Pairs and Circle.

Example in Pairs: a card is used on turn 4 (A v C).

| Turn | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|
| Normal | A v C | C v A | B v C | A v B | B v A | C v B | A v C |
| Reversed | A v C | B v A | C v B | A v C | C v A | B v C | A v B |

- Nobody ever acts twice in a row, and in Pairs a reversal never causes two attacks between turns.
- **Decided:** it works like a reverse card in Uno, with no limit on how soon the order can be reversed again. In Pairs, one
  reversal makes the longest wait 4 turns. Several close together can make it longer: 6 turns after two, and up to 12 if all
  three players use both cards.
- **The Spell** delays the player who was about to act next. Use it when that player is the bigger threat.
- **The Trap** makes its user act next, if they were not next already. If they were, it delays them instead, so timing matters.
  The turn display shows who is next.
- **In Circle,** a reversal also swaps who attacks whom.

Suggested limits:

- Usable from turn 3, once everyone has had a turn. Otherwise a player could be attacked before their first turn.
- One copy of each per deck.
- Two reversals in the same turn cancel out.
- They can be negated like any other card.

How players get the cards is open: as rare cards in the draft packs, or one offered to everyone.

The Spell and the Trap are now called Time Roulette Reversed and Fairy Ring Detour. They belong to a full set of reversal cards
with its own story and art, in [hourfae-cards.md](hourfae-cards.md). More ideas are in [card-ideas.md](card-ideas.md).

## Session rules

| Topic | Rule | Status |
|---|---|---|
| Turn limit | 66 turns per game by default, adjustable by the host. Everyone gets 22 turns | Decided |
| Time per turn | The same clock as Draft Duels today (3 minutes), adjustable by the host | Decided; the 3 minutes are read from the code |
| Running out of time | Eliminated from the current game, not from the match | Suggested |
| Reconnecting | Allowed, with the rules Draft Duels already have: drops under 20 seconds are free, then each player has 5 minutes offline in total per match | Decided |
| Offline while sitting out | Costs nothing until that player's next turn on the board | Decided |
| Offline time used up | The session is paused and can be saved. See [Pausing and saving](#pausing-and-saving) | Decided |
| Missing when the next game starts | That player forfeits the game automatically. See [Pausing and saving](#pausing-and-saving) | Decided |
| Between games | A room setting: **Draft picks** (default) or **Shop** | Decided |
| Draft picks | 5 relics and 5 packs are offered, as in 2v2 Draft today; each player takes one of each | Decided |
| Shop | Players spend coins on cards, packs and relics, as in Tag Duels. See [Shop setting](#shop-setting) | Decided; details suggested |
| Banlist | None at first, like Draft Duels today (three copies per card name). In the shop setting, players can [pay to ban and limit cards](#ban-and-limit-shop) | Decided |

Custom limits work best as multiples of 6, so everyone gets the same number of turns and the last pair finishes.

The first Deck of a session can have as few as 20 cards, which runs out around turn 46. Later Decks need at least 30, then
40, so only the first game can end that way before the turn limit.

If every turn used the full 3 minutes, one game could pass three hours. That is accepted, since the mode is for friends.

### Pausing and saving

**Decided:** a session can be paused and saved, then continued later. This replaces eliminating a player who stays offline
during a game.

**Decided:** a player who is missing when the next game starts forfeits that game automatically. The other two play it
without a vote.

Suggested details for the forfeit:

- The other two wait until the missing player's 5 minutes offline are used up. Then the game starts without them.
- It costs that game only. A player who comes back joins again from the next game.
- A forfeited game gives 0 points, not the 1 point for 3rd place. Otherwise a player at 8 points could win the match by
  staying away. The other two get 3 and 2 as usual.
- Nobody gets the elimination reward for a forfeit.
- They miss the draft picks they were not there for.
- With two players missing, no game starts. The last player waits or leaves.

Suggested:

- **After a drop,** the game waits once that player is needed on the board. When their 5 minutes are used up, the other two
  choose together: keep waiting, save and close, or continue without them. Continuing eliminates the missing player from
  that game only.
- **Saving on purpose** works at any time, if everyone connected agrees.
- **A save holds everything:** the current game, points, cards, relics, coins, curses and room settings.
- **Continuing:** all three find the session in a list of saved sessions and open the same room again. It starts once
  everyone is back.
- **Lost or new device:** the other two can give the empty seat to a player who joins again with the room code.
- **Saves are kept for 30 days** after the last activity.
- **After a game update,** a duel saved halfway starts again from its first turn with the same Decks. Points, cards and
  relics are kept.

### What the player sitting out sees

**Decided:**

- They watch from the seat of the player who replaced them.
- They see the board, and only the backs of both hands. Face-down cards stay hidden.
- They can click cards on the board and in the Graveyards for details, and read the duel log.

In Pairs:

| Turns | Fight | Sitting out | Watches from |
|---|---|---|---|
| 1-2 | A v B, B v A | C | A's seat (nobody was replaced yet; suggested) |
| 3 | C v B | A | C's seat |
| 4-5 | A v C, C v A | B | A's seat |
| 6 | B v C | A | B's seat |
| 7-8 | A v B, B v A | C | A's seat |

Suggested: a button for everyone to open the public side of the third player's board, since it is off screen.

### Relics

**Decided:** relics follow the same principle as cards. The first playable version has none, because relic code is written for
two sides and has to be adapted to three players first.

- **Passive relics** work only while their owner is on the board. "Opponent" means the player they face.
- **Effects aimed at a specific player or card** stay on that target through every rotation, like Xing Zhen Hu.
- **Effects that reach the opponent outside a fight**, such as at the start of the Duel, apply to every opposing player.
  Parasite Infestation shuffles one card into both opponents' Decks.

Of the 142 Draft relics whose text was available, 22 mention the opponent, and nearly all are passive (Eternal Flame, Hot
Deck, Territory, Loyalty).

**Suggested:** "Once per Duel" (Echo Glass, Boss Monster) means once per game, not once per opponent.

## Cursed relics setting

**Decided:** the host can include cursed relics when making the room. The game now shows them to players as *shadow relics*:
a strong bonus with a drawback. They follow the relic rules above: passive effects work only while their owner is on the
board.

### Midpoint reward

**Decided:** cursed relics are offered once per match, after game 2, on top of the usual draft picks or shop.

| Player | Choice |
|---|---|
| Last place | Takes a relic **without its drawback**, or skips |
| The other two | Must take a relic **with its drawback**; they cannot skip |

Suggested:

- Everyone gets their own 3 relics to choose from, as after a boss in solo runs.
- Last place is the player with the fewest points. Ties are common after two games (about 1 in 3 matches between equal
  players), so the one who finished lower in game 2 counts as last. If that is tied too, both get the last-place deal.
- A relic taken without its drawback stays that way for the whole session.
- Last place is only offered relics whose drawback can be separated. Leave out those that are random or affect both
  players, such as Jester's Coin, Duelist's Wager, Reversed Remedy and Narrow Gate.

Watch whether players lose game 2 on purpose to get the better deal.

### Changed and banned relics

**Decided:** relics can be rebalanced or banned for this mode. A relic that only works in a certain combination gets a more
balanced version, or a simpler bonus such as ATK/DEF. Changed text is red with a tooltip, as for cards.

The texts of 55 cursed relics were read (from version 0.2.66). Every value below is **suggested and untested**.

| Relic | Problem | Suggestion |
|---|---|---|
| Zombie's Bargain | Banned from online play today, because matches against it were unwinnable | Banned |
| About 12 relics for coins, shops or victory rewards, such as Black Market Seal and Loaded Purse | They need the shop, and most assume a single winner | Left out at first |
| Premature Triumph | "You always go first" clashes with the dice | Its owner takes the first seat. If two players have it, they roll |
| Hollow Chalice | 600 LP on each of its owner's turns can reach 13,200 LP in a 66-turn game | 300 LP |
| Fusion Fever | Needs Fusion Monsters | Your monsters gain 300 ATK. You cannot Tribute Summon or Tribute Set |
| Ritual Scar | Needs Ritual Summons | Your monsters gain 300 ATK and lose 300 DEF |
| Trapbound Idol | Needs Trap Monsters | Your monsters gain 300 DEF. You pay 300 LP to activate each Spell |
| Set It Up | Needs one chosen card, and starts with 3 fewer cards | Your monsters gain 200 ATK/DEF. You start with 1 fewer card |
| Defense Proficiency | Halving all damage rewards hiding for 2nd place | Unchanged; watch it in playtests |

Normal relics that need a certain card family can be changed the same way. Relic sets that fuse keep the option Draft Duels
already has to turn fusing off.

## Hex a rival

**Decided:** the last-place player can put a curse on a rival for one game.

Everything below is **suggested and untested**.

- It is its own room setting, so it can be tested apart from cursed relics.
- A player may hex after a game they finished last in, once per match. After an instant win, both losers may.
- They choose the rival and one of 3 random curses. Everyone sees who was cursed and with what.
- No hexes after game 2, because last place already gets the midpoint reward then.
- The curse lasts for the next game only.

Curses to start with, taken from the game's boss curses:

| Curse | Effect on the cursed player |
|---|---|
| Cracked Blade | Monsters lose 200 ATK |
| Open Wound | Takes 50% more battle damage |
| Shadow Toll | Takes 100 damage at the end of each of their turns (normally 200, which could reach 4,400 in 22 turns) |
| Thin Ranks | Starts with 1 fewer card (normally 2) |
| Hand Limiter | Hand size limit is 2 lower |
| Spell Jammer or Trap Jammer | Pays 300 LP to activate each Spell, or each Trap |
| Junk | 5 weak cards are shuffled into their Deck for that game |
| Relic Seal | Half of their relics do nothing |

Leave out curses that affect every player (No Specials Allowed, Reversed Might, Effect Reverser) and Time Limit, which gives
the opponent a Final Countdown.

## Shop setting

**Decided:** the host can replace the draft picks between games with a shop and coins like those in Tag Duels. Draft picks
stay the default. Everything below is **suggested and untested** unless marked as decided.

### What changes from Tag Duels

| | Tag Duels today | Draft Onslaught |
|---|---|---|
| Coins | One team wallet | One wallet per player; unspent coins carry over |
| Stock | One shared shop | Each player has their own shop, visible only to them |
| Buying and rerolling | Both partners must agree | Each player decides alone |
| Who earns coins | The winning team | Everyone, after every game. 2nd and 3rd place earn more than 1st (decided) |
| Coins for actions | Yes, for the winning team | Yes, for every player (decided) |
| Slow-duel penalty | Starts after turn 10 | Off |

Everyone shops at the same time, with a 3-minute limit. The first shop opens after game 1. Prices stay as they are: single
cards about 8-30 coins, packs 20-35, and rerolls 10, 20, 40, 60 and up.

The slow-duel penalty has to go. At 66 turns it would take 874 coins, more than twice the 400 one duel can pay.

### Coins per game

| Source | Coins |
|---|---|
| 1st place | 160 |
| 2nd place | 280 |
| 3rd place, or tied for 3rd | 400 |
| Actions: summons, attacks, Spells, Traps and so on | Up to 40 |

- This is close to what draft picks give: one relic (often about 100 coins) and three boosters (up to 35 each).
- Actions use Tag's milestones, such as 2 coins for the first summon and 4 more at three summons. Each milestone pays once
  per game. Leave out the ones that need a win.
- The limit of 40 matters. All of Tag's milestones together pay hundreds of coins, and long games would reach most of
  them. The limit also means 3rd place always earns more than 1st: at least 400 against at most 200.
- Eliminating a player gives no coins, because it already gives a card and a better place.
- **Decided after playing:** the steps between places are 120 coins, so that a player who did well does not also pull ahead in
  the shop.
- **Decided:** whoever surrenders gets the 160 coins of 1st place at most, plus actions.
- Watch for losing on purpose: 3rd place gets 240 more coins for 2 fewer points.
- **Decided:** one of the three boosters is always the player's own character pack, also after a reroll, to help them build
  their Deck. Characters without one get a random duelist's pack.
- One of the three boosters is always a Midnight one: Midnight Games, Midnight Festival or Court of the Hourfae. The
  draft picks also offer one of them each time. Court of the Hourfae always brings 3 Hourfae cards, the others 1.
- If everyone reaches 40 in every game, pay less per milestone so that actions still make a difference.
- Offer only relics from the Draft pool. Relics about coins and shops can come later.

## Ban and limit shop

**Decided:** in the shop setting, a separate menu lets players pay coins to ban or limit cards.

- The ban list offers up to 3 cards from the other players' Decks, never cards that are only in your own. Rerolling the
  offer costs coins.
- The limit list works the same way and is cheaper. It limits a card to 2 copies or 1 copy.
- Bans and limits start with the next game and stay for all later games.
- In later shops, a card already on a list can appear as one of the 3 offers. Paying for it removes it from the list.
  Players cannot remove a card directly.

**Decided** prices, still untested:

| Action | Coins |
|---|---|
| Ban a card | 120 |
| Limit a card to 1 copy | 80 |
| Limit a card to 2 copies | 50 |
| Reroll one offer | 10, then 20, then 40 |
| Remove a card from a list | The same as it cost to put it there |

A player earns about 160-440 coins a game and a relic often costs about 100, so a ban costs roughly a relic.

- **One ban and one limit** per player in each shop (decided). Otherwise two players could take apart a third player's Deck
  at once.

### Shop screen with the ban menu

**Decided:** the shop screen is redesigned a little so that the ban menu fits in.

Suggested: two tabs above the stock, **Stock** and **Ban list**. Only the left side changes between them. The right side, with
the coins, Buy, Edit Deck and Next, stays the same, so a ban uses the same wallet and the same Buy button as a card.

```
[ Stock ] [ Ban list ]                          | 186 coins
------------------------------------------------|
Ban a card, 120 coins              [Reroll 10]  | Edit Deck
[card] [card] [card]                            | Buy
Limit a card                       [Reroll 10]  | Next
[card] [card] [card]    x2: 50     x1: 80       |
On the list now                                 | Relics
Banned: ...   1 copy: ...   2 copies: ...       | [ ] [ ] [ ]
```

- Offers use the same card tiles, price badges and check boxes as the stock.
- Under a card in the limit row, two small buttons choose 2 copies or 1 copy.
- An offer that would remove a card from a list is marked "Lift the ban" or "Lift the limit".
- After a ban is bought, the ban row shows it and closes until the next shop. The limit row works the same way.
- The shop's big Reroll button changes only the stock. The two small ones change only their own row.
- The tab shows a dot when it has something the player can still buy.
- On phones, the tabs stay at the top and each row scrolls sideways.
- Without the shop setting there are no tabs, and solo and Tag shops keep today's screen.

Suggested:

- **Removals:** at most 1 of the 3 offers is a card already on the list, and only about half of the time. Removing a card
  uses up that player's one ban or limit for the shop.
- **Bans apply to everyone,** including the player who paid.
- **At least one game.** A card cannot be removed from a list in the first shop after it was added, so lists do not flip
  back and forth.
- **The owner gets 30 coins** when a card in their Deck is banned. The card stays in their collection and works again if the
  ban is removed.
- **Do not show whose card it is.** The offer reveals cards from opponents' Decks. That is useful scouting, and paid rerolls
  buy more of it.
- **The limit list only offers cards that a limit would change,** meaning a Deck holds 2 or more copies. Drafted Decks have
  many single copies, so this list will often be short.
- **Order:** everyone shops, then all bans and limits are shown together, then everyone can edit their Deck, then the next
  game starts. The Deck step is needed because a ban can push a Deck below its minimum size.
- **Playing on** after a match keeps both lists.

Watch for bans on one Exodia piece or Final Countdown. One ban ends the whole plan, which may be good counterplay or may
make those Decks pointless.

## Open questions

Each has a suggested answer to start testing with. Suggestions in the tables above also still need confirming.

| Question | Suggested answer |
|---|---|
| Does A draw on turn 1? | Yes. The game already lets the first player draw ([technical-notes.md](technical-notes.md)), and A has the weakest start |
| Is a decked-out player eliminated? | Yes, as at 0 LP |
| What if LP is tied at the turn limit? | Sudden death: the next LP change decides it |
| Are relics on? | Yes, as in Draft Duels today. The first game has none, because picks start after it |

## Four players

**Decided (2027-01-01):** the host chooses 3 or 4 players; the mode is called "Draft Onslaught (3-4 players)". Built on
the `midnight-games` branch. What differs from three players:

| | 3 players | 4 players | Status |
|---|---|---|---|
| Who plays | Two fight, one sits out | Two fight, two sit out | Decided |
| Pairs order, a round | 6 turns | 12 turns: everyone attacks every rival once | Built, suggested |
| Circle order | A, B, C | A, B, C, D | Built, suggested |
| Turn limit | 66 (30, 48, 66, 90, 120) | 96 (48, 72, 96, 120) | 120 decided, rest suggested |
| Turns without attacks at the start | 2 | 3 | Built, suggested |
| Final Countdown | 30 turns | 40 turns, 10 fewer for each player who is out | Built, suggested |
| Points | 3, 2, 1; first to 9 | 4, 3, 2, 1; first to 12 | Built, suggested |
| Coins by place | 160, 280, 400 | 160, 280, 400, 540 | Decided |
| Draft offers | 5 | 6 | Built, suggested |

- When one of four is out, the other three go on in the three-player order, and turn order can still be reversed.
- An effect that hurts "the player who is sitting out" is shared by the two players sitting out.
- Only one missing player can be forfeited between duels; with two missing, the next duel waits.
