# Other three-player modes

Ideas separate from [Draft Onslaught](draft-onslaught.md). None of them has been built or tested.

## Rotating 1v1v1 Draft

Three players share a Draft room and play normal 1v1 duels in turn while the third spectates.

| Duel | Players | Spectating |
|---|---|---|
| 1 | A v B | C |
| 2 | B v C | A |
| 3 | A v C | B |

**Decided:** the top of the screen shows the current duel and the next one, as in
[Draft Onslaught](draft-onslaught.md#turn-display). Here each line is a whole duel, not a turn:

```
Current: A vs B
Next:    B vs C
```

**Suggested win rule:** winning both of your duels in a cycle wins the match. At one win each, play another full cycle.

"First to 2 wins" is unfair here. At 1-1-1, the next duel is A v B, so one of them wins the match and C is out without
playing. How drawn duels count is still open.

- **For:** the duel engine stays unchanged, and Draft rooms, 2v2 seats, relics and spectating already exist.
- **Against:** one player sits out every duel. Draft Onslaught was proposed to fix this.

## 3 players vs 3 AI in Tag Duels

This now has its own page: [tag-3v3.md](tag-3v3.md).

## Effort compared

| Mode | Duel engine | Server rooms | Screens | Overall |
|---|---|---|---|---|
| Rotating 1v1v1 Draft | Unchanged | Three seats, rotation, scoring | Lobby, scoreboard | Medium |
| Single 3v3 duel vs AI | Probably unchanged | Three seats | Tag screens | Medium to hard |
| Draft Onslaught | Modified | Three seats, elimination, turn order | Third player's state, frozen view | Hard |
| Full three-player Tag run | Probably unchanged | Three seats | Most Tag screens, plus campaign rules | Hard |

## Rotating 1v1 for four players

**Decided (2027-01-01):** "Rotating 1v1 (3-4 players)"; the host chooses 3 or 4. With four, a cycle has six duels (A-B, C-D,
A-C, B-D, A-D, B-C), the other two watch, and winning all three of your duels in a cycle wins the match.
