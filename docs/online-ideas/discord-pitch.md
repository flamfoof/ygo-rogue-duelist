# Messages for the developer

Drafts only; not sent. Send the first one, and the second if they are interested.

## Opening question

> Hi! Would you be open to a three-player online Draft mode? I have two ideas:
>
> 1. **Rotating Draft:** three players take turns in normal 1v1 duels (A v B, B v C, A v C) while the third spectates.
>    Winning both your duels in a cycle wins the match.
> 2. **Draft Onslaught:** all three share one session with their own LP. Each turn is a 1v1 and the third player is
>    frozen. The last one standing wins.
>
> The first looks like it could reuse your Draft rooms, 2v2 seats and spectating. The second would also need engine
> changes. I have design notes, and I can help with the code if you'd consider either one.

## Draft Onslaught details

> Turn order, with the turn player first: A v B, B v A, C v A, A v C, B v C, C v B, then repeat. Everyone acts every third
> turn and fights both opponents in both directions. Nobody attacks on turns 1 and 2.
>
> The hard part is the engine. `tag_swap` changes only hand, Deck and Extra Deck, and this mode would also need to swap
> LP, field, Graveyard, banished cards and active effects. Does that sound realistic to you, or is it a dealbreaker?
