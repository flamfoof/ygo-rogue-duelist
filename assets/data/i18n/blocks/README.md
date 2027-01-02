# Words of the Mod Maker's newer effect blocks

One file per language, used by `android/web/src/cards/block-text.js` and shipped inside the language's
randomized-card table (`tools/i18n/build_bundles.py`). `fr.json` is the model: every file has the same keys.
Terms (Special Summon, GY, Deck, phases, LP...) follow `data/i18n/random/<lang>.json`, which players already see.

- `ends`: how a clause closes for each English mark. `{clause}` is the clause.
- `fixes`: [regular expression, replacement] pairs for the language's contractions, applied to a finished clause. A language may use
  marks of its own that its `fixes` always take out again: `¦before ";"¦elsewhere¦` in Japanese and Chinese, `§...§` around
  what a Chinese counter word goes with, `@when` and `@while` for Turkish endings.
- `frames`: the sentences around a state or a clause ("if ...", "you can ..."). `can` wraps the first half of a `[can|alone]` pair.
- `card`: how a kind of card is written.
  - `nouns`: `[kind, "one|many"]`, with an object form after them where the language has one (`"one|many|one, object|many, object"`).
  - `genders`: a number per kind; `gender_count`: how many there are.
  - `order`: the parts of a kind of card. Each part brings its own spaces (`" face recto"`) and is empty when unused.
  - `counted`: "2 cards" per kind (`card` is the default), `one`: "a card", `name_end`: words after a quoted name, `[subject, object]`.
- `words`: the values of a slot. `sentences`: the English sentence and its translation, the same slots in any order.

Inside a translation:

- `[after "you can"|on its own]`: two forms of a verb.
- `«you|anyone else»`: the verb after `{who}`.
- `<a|b>`: an ending by gender (of the first card named in the sentence); twice as many: singular ones, then plural ones.
- `{cards:object}`, `{a_card:object}`...: the noun in its object form.
- `{before:alone}`: a cost as a sentence of its own ("discard 1 card"), not after "you can".
