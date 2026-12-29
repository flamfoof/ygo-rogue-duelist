# Messages for the developer

Drafts only; not sent. Send them in order, and wait for an answer before the next one. Each fits in one Discord message.

## 1. Clearer shop picks in Tag Duels

A small change that helps the game as it is now.

> Hi! My friends and I play a lot of Tag Duels, and we keep mixing up who picked what in the shop. In the default Look, my
> picks and my teammate's are both outlined in light blue.
>
> Would you be open to giving each player a fixed color and number? For example, a blue outline with "P1" and an orange one
> with "P2", in every Duel Look. The total could be split the same way: "P1 45 + P2 30 = 75 / 120 coins".
>
> As far as I can tell it only touches the shop tiles and their styles, not the server. I'm happy to help with it if you'd
> take it.

## 2. A three-player mode

> We're usually three people, so we've been designing a three-player mode called **Draft Onslaught**. Would you ever consider
> something like it?
>
> - Everyone drafts as in Draft Duels, then all three share one game, each with their own LP and field.
> - Every turn is a normal 1v1. The third player is frozen until they're back on the board.
> - Last one standing wins. Places score 3, 2 and 1 points, and the first to 9 wins the match.
>
> It's only a design so far, nothing is built. The rules are here:
> https://github.com/flamfoof/ygo-rogue-duelist/tree/online-ideas/docs/online-ideas

## 3. The technical question

Only if they are interested.

> The part I'm least sure about is the engine. `tag_swap` changes only the hand, Deck and Extra Deck. This mode would also need
> to swap LP, field, Graveyard, banished cards and active effects, so it probably needs a custom build of ocgcore.
>
> Does that sound realistic to you, or is it a dealbreaker? If it is, a simpler version could rotate normal 1v1 Draft duels
> between three players while the third spectates. That one shouldn't need any engine changes.

## If they ask for more

- **Three-player Tag Duels** against three AI: [tag-3v3.md](tag-3v3.md). Mention it later, because it is the largest change.
- **If they decline:** ask whether they mind a self-hosted version for friends. The code's CC0 license allows it, but asking
  is polite.
