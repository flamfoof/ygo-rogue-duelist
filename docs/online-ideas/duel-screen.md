# Duel screen improvements

Changes to the duel screen that help every mode, including the ones the game has today. Nothing here has been built.

- **Card highlights while activating:** below.
- **Current and next fight:** [turn display](draft-onslaught.md#turn-display).
- **Scrolling back through the duel:** [recap menu](draft-onslaught.md#recap-menu).

## Card highlights while activating

**Decided:** while a card is being activated, the screen clearly shows which card is activating and which cards are already
selected.

**Why it is unclear today:** cards that can be chosen (`selectable`, `reaction-available`) and cards that are chosen
(`target-picked`, `reaction-picked`) all glow in the accent color, light blue by default. Mostly the strength of the glow and a
white rim differ. Chosen target cards in the hand also rise a little, but cards on the field do not.

Suggested look:

| State | Border | Extra sign |
|---|---|---|
| Activating | Thick gold `#ffcf40` | "Activating" label |
| Can be chosen | Thin light blue `#bcdff6`, no glow | None |
| **Chosen** | Thick green `#4be07a` | Check mark, or its number when the order matters |
| Cannot be chosen | None | Dimmed |

- **Different shapes as well as colors.** The label, check mark and dimming work for color-blind players too.
- **The same colors in every Duel Look.** In Millennium Stone the accent color is gold, so it would clash with "Activating".
- **A line** runs from the activating card to each chosen card.
- **One status line** says what is needed: "Mystical Space Typhoon: choose 1 Spell or Trap (0 of 1)".
- **Tapping a chosen card again** removes it, where the rules allow that.
- **Opponents see it too:** the activating card in gold and its targets in green, once the targets are final. Hidden cards stay
  hidden.
- **Chains:** the card that is resolving is gold. Earlier links keep their chain number without the gold border.

### What has to change

- Colors and borders: the four classes above, under `android/web/styles/mobile/`. Ten files name them, and several repeat the
  same rule, so search for the class names and change all of them. Start with `_13-duel-choices.scss` and
  `_27-boss-reveal.scss`.
- The activating card needs a class of its own. The heading of a card list already shows the card that asks
  (`pick-heading.js`), so the source is known there.
- `selection-feedback.js` already puts a "Selected" frame on targets after they are chosen. Use the new look there as well.

The border change alone is small, needs no server or engine work, and could be offered to the developer with the clearer
Tag shop.
