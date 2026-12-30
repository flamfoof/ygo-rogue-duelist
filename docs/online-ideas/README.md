# Online mode ideas: handoff

Design notes for new three-player online modes. **Nothing here has been built or playtested.** The code notes come from
reading the source at version 0.2.71 (commit `b430bf5`, 2026-12-29); check them against the current code.

The main proposal is **Draft Onslaught**: three players share one duel session, each with their own LP. Every turn is a
normal 1v1 between two of them while the third is frozen. A player who runs out of LP is out, and the last one left wins
the game. Games score 3, 2 and 1 points by finishing order, and the first player to 9 points wins the match.

## Files

- [draft-onslaught.md](draft-onslaught.md): rules, the reasons behind them, weak points and open questions.
- [card-ideas.md](card-ideas.md): ideas for monsters, Spells, Traps and relics made for Draft Onslaught.
- [playtest.md](playtest.md): one-page rules and a results log for testing by hand with real decks.
- [duel-screen.md](duel-screen.md): clearer card highlights and other duel screen changes for every mode.
- [tag-3v3.md](tag-3v3.md): Tag Duels for three players against three AI duelists.
- [other-modes.md](other-modes.md): rotating 1v1v1 Draft matches, and the effort of each mode compared.
- [technical-notes.md](technical-notes.md): what the code allows, files involved, hosting and merging updates.
- [discord-pitch.md](discord-pitch.md): short messages for asking the game's developer.

## How certain each part is

| Label | Meaning |
|---|---|
| Decided | Chosen by the person who proposed the mode |
| Suggested | Recommended during design, not confirmed yet |
| Untested | Reasoned on paper only; a playtest or prototype may change it |

## Summary of findings

- None of these modes can be made as a mod. The server fixes the room size, and the mod API has no online functions.
- The official servers refuse modified builds. The modes need either the developer's approval or a self-hosted version.
- Rotating 1v1v1 Draft is the smallest change. Draft Onslaught also needs a modified duel engine.
- Draft Onslaught adds two cards of its own, a Spell and a Trap that reverse the turn order.
- A shop with coins can replace the draft picks between games as a room setting. Build the default draft picks first.
- Including cursed relics is also a room setting. Draft rooms had them until 2026-12-23, so
  their duel effects exist. Versions without the drawback and one-game curses on rivals are new work.

## Rejected ideas

Suggested and turned down, so do not propose them again: CPU players filling empty seats in Draft Onslaught, betting by
eliminated players, room presets, and a "Handshake Deal" truce card.

## Next steps

1. Playtest Draft Onslaught by hand ([playtest.md](playtest.md)).
2. Settle the open questions in [draft-onslaught.md](draft-onslaught.md).
3. Offer the developer the clearer Tag shop first, then ask about a three-player mode ([discord-pitch.md](discord-pitch.md)).
4. Prototype the engine's full player swap on a local machine before any lobby or screen work. It is the largest risk.
5. Build three-player Draft rooms, then the mode's screens.
