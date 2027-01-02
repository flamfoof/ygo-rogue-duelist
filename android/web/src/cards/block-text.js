// The Mod Maker's newer effect blocks in the player's language. Their texts name any kind of card ("face-up Level 4 or
// lower DARK monsters"), so no table of whole clauses (random-text.js) can hold them all. Here a clause is matched against
// a sentence with slots ("banish {cards} from your GY"), and the slots are translated on their own. The words are in
// data/i18n/blocks/<lang>.json, shipped inside that language's randomized-card table; README.md there explains them.
// No DOM here, and nothing runs for a text whose clauses the table already has.
const MAX_DEPTH = 4; // a clause in a clause ("if ..., at the start of ..., draw 1 card"), no deeper
const TYPES =
  "Beast-Warrior|Winged Beast|Sea Serpent|Spellcaster|Warrior|Fairy|Fiend|Zombie|Machine|Aqua|Pyro|Rock|Plant|Insect|Thunder|Dragon|Beast|Dinosaur|Fish|Reptile";
const ATTRIBUTES = "EARTH|WATER|FIRE|WIND|LIGHT|DARK";
const NAMES = `"[^"]*"(?:(?:, |,? or )"[^"]*")*`;
const STAT = "\\d+ (?:or (?:less|more) )?(?:ATK|DEF)";
const MENTIONS = ' that mentions? "[^"]*"';
// A kind of card as mod_blocks.noun writes it, every part but the noun optional.
const CARD =
  `(?:(?:face-up |face-down )?${NAMES}|(?:face-up |face-down )?(?:Attack Position |Defense Position )?(?:Tribute Summoned )?(?:Special Summoned )?` +
  `(?:Level \\d+(?: or lower| or higher| to \\d+)? )?(?:non-Effect )?(?:(?:${ATTRIBUTES}) )?(?:(?:${TYPES}) )?(?:"[^"]*" )?` +
  `(?:(?:Normal|Effect|Fusion|Ritual|Flip|Spirit|Toon|Union|Gemini|Tuner|Synchro|Xyz|Pendulum|Link|Quick-Play|Continuous|Equip|Field|Counter) )*` +
  `(?:[Mm]onsters?|Spells?/Traps?|Spell Cards?|Trap Cards?|Spells?|Traps?|cards?)(?: with ${STAT}(?: and ${STAT})*)?(?:${MENTIONS})?(?: \\(except Tokens\\))?)`;
const CARD_PARTS = new RegExp(
  `^(face-up |face-down )?(Attack Position |Defense Position )?(Tribute Summoned )?(Special Summoned )?` +
    `(?:Level (\\d+)( or lower| or higher| to \\d+)? )?(non-Effect )?(?:(${ATTRIBUTES}) )?(?:(${TYPES}) )?(?:"([^"]*)" )?` +
    `(.+?)(?: with (${STAT}(?: and ${STAT})*))?(${MENTIONS})?( \\(except Tokens\\))?$`,
);
// Slots whose text is one of the language file's own words, and slots with a shape of their own.
const WORD_SLOTS = [
  "place",
  "from",
  "until",
  "stat",
  "different",
  "played",
  "gone_from",
  "rest",
  "column",
  "by",
  "instead",
  "materials",
  "position",
  "who",
  "counter",
  "phase",
  "origin",
  "deed",
  "feat",
  "event",
  "tally",
  "kind",
  "hit",
  "ability",
];
const SHAPES = {
  cards: `\\d+ ${CARD}`,
  a_card: `an? ${CARD}`,
  card: CARD,
  all_cards: CARD,
  number: "\\d+",
  level: "\\d+",
  atk: "\\d+",
  def: "\\d+",
  type: TYPES,
  attribute: ATTRIBUTES,
  name: `"[^"]*"`,
  state: ".+",
  clause: ".+",
  before: ".+",
};
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// {regex, slots, local} of one sentence of the language file.
function compile(english, local, words) {
  const slots = [];
  const source = escape(english).replace(/\\\{(\w+)\\\}/g, (_, slot) => {
    slots.push(slot);
    if (!WORD_SLOTS.includes(slot)) return `(${SHAPES[slot]})`;
    const known = Object.keys(words[slot] || {});
    return `(${known
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join("|")})`;
  });
  return { regex: new RegExp(`^${source}$`, "i"), slots, local };
}
const compiled = new WeakMap();
function sentencesOf(blocks) {
  if (!compiled.has(blocks))
    compiled.set(
      blocks,
      Object.entries(blocks.sentences).map(([english, local]) =>
        compile(english, local, blocks.words),
      ),
    );
  return compiled.get(blocks);
}

// English the blocks write in more than one way, brought to the one the language files have.
const normal = (text) =>
  text
    .replace(
      /^(you control|your opponent controls) (at least|at most|exactly) (.+)$/i,
      (_, place, how, cards) =>
        `there are ${how} ${cards} ${place.toLowerCase()}`,
    )
    .replace(/^there is (?=at |exactly)/i, "there are ")
    .replace(/^an? ([\w-]+(?: \w+)?) is placed on /i, "a $1 is placed on ")
    .replace(/the top card of your Deck$/i, (top) =>
      /^excavate/i.test(text) ? "the top 1 cards of your Deck" : top,
    )
    .replace(/^banish the top card of/i, "banish the top 1 cards of")
    // "their next 2 Draw Phases": the language files name one phase
    .replace(/( next \d+ .*Phase(?: 1| 2)?)s$/, "$1")
    .replace(
      /^(discard|return|send) (\d+ .+) that are banished/i,
      "$1 $2 that is banished",
    )
    .replace(/Special Summon once per turn$/, "Special Summon 1 times per turn")
    .replace(
      /Special Summon twice per turn$/,
      "Special Summon 2 times per turn",
    )
    .replace(
      /^(your opponent|a player) (takes|pays|gains|activates|sets|draws(?= a card)) /i,
      (_, who, verb) => `${who} ${verb.slice(0, -1)} `,
    )
    .replace(
      /(damage (?:your opponent|each player)) takes (?=is |becomes )/i,
      "$1 take ",
    )
    // the language files have one sentence for every place, and a plain number of turns or phases
    .replace(
      /^(the total Level of all) face-up (?=monsters you control)/i,
      "$1 ",
    )
    .replace(/the (\d+)(?:st|nd|rd|th) turn after/i, "turn $1 after")
    .replace(
      / (\d+)(?:st|nd|rd|th) End Phase (?=after activation)/i,
      " End Phase $1 ",
    )
    .replace(/(Counter)s /g, "$1 ");

class Translator {
  // table: the language's randomized-card table; tools: {name, digits, lookup} of random-text.js.
  constructor(table, tools) {
    this.blocks = table.blocks;
    this.table = table;
    this.tools = tools;
  }
  // The words of a kind of card: count a number, "one" ("a card"), "many" ("cards") or null.
  card(text, count, form = 0) {
    const { card } = this.blocks;
    const parts = /^(?:face-\w+ )?"[^"]*"(?:,| or|$)/.test(text)
      ? null
      : CARD_PARTS.exec(text);
    if (!parts) return this.named(text, count, form);
    const [
      ,
      face,
      position,
      tributed,
      special,
      level,
      limit,
      nonEffect,
      attribute,
      type,
      set,
      noun,
      stats,
      mentions,
      notToken,
    ] = parts;
    const base =
      card.nouns[
        noun
          .replace(/s(?=$|\/)/g, "")
          .replace(/ [Cc]ard$/, "")
          .toLowerCase()
      ];
    if (!base) return undefined;
    const many = count === "many" || count > 1,
      gender = card.genders?.[base[0]] ?? 0;
    const flag = (word) => (word ? card.words[word.trim()] : "");
    const levelKey = limit?.startsWith(" to")
      ? "to"
      : (limit?.trim() ?? "exactly");
    const filled = card.order.replace(/\{(\w+)\}/g, (_, part) => {
      switch (part) {
        case "noun":
          return this.forms(base[1], many, form);
        case "level":
          return level
            ? card.level[levelKey]
                .replace("{number}", this.tools.digits(level))
                .replace(
                  "{number2}",
                  this.tools.digits(limit?.match(/\d+/)?.[0] ?? ""),
                )
            : "";
        case "attribute":
          return attribute
            ? card.attribute.replace(
                "{word}",
                this.table.attributes[attribute] ?? attribute,
              )
            : "";
        case "type":
          return type
            ? card.type.replace("{word}", this.table.types[type] ?? type)
            : "";
        case "set":
          return set
            ? card.set.replace("{word}", this.tools.name(set) ?? set)
            : "";
        case "stats":
          return stats ? this.stats(stats) : "";
        case "mentions":
          return mentions ? this.mentions(mentions, many) : "";
        case "face":
          return flag(face);
        case "extra":
          return [position, tributed, special, nonEffect, notToken]
            .map(flag)
            .join("");
      }
      return "";
    });
    return this.counted(this.agree(filled, gender, many), base[0], count);
  }
  // 'that mentions "Dark Magician"': "one card|many cards", or one form for both
  mentions(text, many) {
    const [one, more = one] = this.blocks.card.mentions.split(/\|(?![^<]*>)/);
    return (many ? more : one).replace("{word}", this.named(text, null, 0));
  }
  // "with 1500 or less ATK and 1000 DEF"
  stats(text) {
    const { card } = this.blocks;
    return card.stats.replace(
      "{stats}",
      text
        .split(" and ")
        .map((one) => {
          const [, number, limit, stat] =
            /^(\d+)(?: or (less|more))? (\w+)$/.exec(one);
          return card.stat[limit ?? "exactly"]
            .replace("{number}", this.tools.digits(number))
            .replace("{stat}", this.blocks.words.stat[stat]);
        })
        .join(card.and),
    );
  }
  // One or more cards by name: "Kuriboh" or "Dark Magician".
  named(text, count, form) {
    const { card } = this.blocks;
    const names = [...text.matchAll(/"([^"]*)"/g)].map(([, name]) =>
      card.name.replace("{word}", this.tools.name(name) ?? name),
    );
    const face = /^(face-up|face-down) /.exec(text)?.[1];
    const words = this.agree(
      face ? card.words[face] : "",
      card.genders?.card ?? 0,
      count === "many" || count > 1,
    );
    const all = names.join(card.or) + (card.name_end?.[form] ?? "");
    // the face goes on the side of the noun it has in this language's order
    const first = card.order.indexOf("{face}") < card.order.indexOf("{noun}");
    return this.counted(first ? words + all : all + words, "card", count);
  }
  counted(words, kind, count) {
    const { card } = this.blocks;
    if (count === "many" || count === null) return words;
    if (count === "one") return card.one.replace("{card}", words);
    return (card.counted[kind] ?? card.counted.card)
      .replace("{number}", this.tools.digits(String(count)))
      .replace("{card}", words);
  }
  // "singular|plural", then the same two in the object form for a slot ending in ":object".
  forms(text, many, form) {
    const list = text.split("|");
    const at = form * 2 + (many ? 1 : 0);
    return list[at] ?? list[many ? 1 : 0] ?? list[0];
  }
  // <a|b|c>: the ending for the noun's gender; twice as many as there are genders: the second half is for the plural.
  agree(text, gender, many) {
    const genders = this.blocks.card.gender_count || 1;
    return text.replace(/<([^<>]*)>/g, (_, list) => {
      const options = list.split("|");
      const plural = many && options.length > genders;
      return (
        options[
          plural
            ? options.length === genders * 2
              ? genders + gender
              : genders
            : gender
        ] ?? options[0]
      );
    });
  }
  slot(slot, text, form, depth) {
    const { words } = this.blocks;
    if (WORD_SLOTS.includes(slot)) {
      const known = Object.keys(words[slot]).find(
        (word) => word.toLowerCase() === text.toLowerCase(),
      );
      return words[slot][known];
    }
    switch (slot) {
      case "cards": {
        const [, number, card] = /^(\d+) (.+)$/.exec(text);
        return this.card(card, +number, form);
      }
      case "a_card":
        return this.card(text.replace(/^an? /i, ""), "one", form);
      case "card":
        return this.card(text, null, form);
      case "all_cards":
        return this.card(text, "many", form);
      case "number":
      case "level":
      case "atk":
      case "def":
        return this.tools.digits(text);
      case "type":
        return this.table.types[text] ?? text;
      case "attribute":
        return this.table.attributes[text] ?? text;
      case "name":
        return this.blocks.card.name.replace(
          "{word}",
          this.tools.name(text.slice(1, -1)) ?? text.slice(1, -1),
        );
      case "state":
        return this.sentence(text, 1, depth + 1);
      default:
        return this.clause(text, depth + 1);
    }
  }
  // A sentence of the file with its slots filled. verb 0: after "you can"; 1: on its own ("[can|on its own]").
  sentence(text, verb, depth) {
    if (depth > MAX_DEPTH) return undefined;
    const plain = normal(text);
    for (const { regex, slots, local } of sentencesOf(this.blocks)) {
      const found = regex.exec(plain);
      if (!found) continue;
      const values = {};
      const person =
        slots.includes("who") && /^you$/i.test(found[slots.indexOf("who") + 1])
          ? 0
          : 1;
      const about = slots.findIndex((slot) =>
        ["a_card", "cards", "card", "all_cards"].includes(slot),
      );
      slots.forEach((slot, i) => {
        values[slot] ??= found[i + 1];
      });
      let missing = false;
      const filled = local
        .replace(/\[([^[\]|]*)\|([^[\]]*)\]/g, (_, can, alone) =>
          verb ? alone : can,
        )
        .replace(/\{(\w+)(?::(object|alone))?\}/g, (_, slot, mark) => {
          // the words before "(but ...)" keep the "you can" of the whole clause
          const word =
            slot === "before"
              ? this.sentence(
                  values[slot],
                  mark === "alone" ? 1 : verb,
                  depth + 1,
                )
              : this.slot(slot, values[slot], mark === "object" ? 1 : 0, depth);
          if (word === undefined) missing = true;
          return word ?? "";
        })
        // after the slots: a word may change with the player too
        .replace(/«([^«»|]*)\|([^«»]*)»/g, (_, you, other) =>
          person ? other : you,
        );
      if (missing) continue;
      return about < 0
        ? filled
        : this.agree(filled, this.genderOf(found[about + 1]), false);
    }
    return undefined;
  }
  genderOf(text) {
    const { card } = this.blocks;
    const noun =
      CARD_PARTS.exec(text.replace(/^(?:an?|\d+) /i, ""))?.[11] || "card";
    const base =
      card.nouns[
        noun
          .replace(/s(?=$|\/)/g, "")
          .replace(/ [Cc]ard$/, "")
          .toLowerCase()
      ];
    return card.genders?.[base?.[0] ?? "card"] ?? 0;
  }
  // A clause without its closing mark: "you can ...", "if ..., ...", "while ..., ...", or a sentence of the file.
  clause(text, depth = 0) {
    if (depth > MAX_DEPTH) return undefined;
    const { frames } = this.blocks;
    const known = depth && this.tools.lookup(text);
    if (known) return known;
    const can = /^you can (?!only )/i.test(text);
    const direct = this.sentence(
      can ? text.replace(/^you can /i, "") : text,
      can ? 0 : 1,
      depth,
    );
    if (direct !== undefined)
      return can ? frames.can.replace("{clause}", direct) : direct;
    const only = /^activate only if (.+)$/i.exec(text);
    if (only) return this.framed(frames.only_if, only[1], null, depth);
    const later = /^otherwise, (.+)$/i.exec(text);
    if (later) return this.framed(frames.otherwise, null, later[1], depth);
    // "if ..., ...": the state may hold commas itself, so every comma is tried
    const lead = /^(if|when|while) (.+)$/i.exec(text);
    if (!lead) return this.listed(text, depth);
    for (
      let at = lead[2].indexOf(", ");
      at > 0;
      at = lead[2].indexOf(", ", at + 1)
    ) {
      const frame =
        lead[1].toLowerCase() === "while" ? frames.while_then : frames.if_then;
      const local = this.framed(
        frame,
        lead[2].slice(0, at),
        lead[2].slice(at + 2),
        depth,
      );
      if (local !== undefined) return local;
    }
    return this.framed(frames[lead[1].toLowerCase()], lead[2], null, depth);
  }
  // Two actions of an effect with three or more: "destroy 1 card, draw 1 card" (", then ..." follows).
  listed(text, depth) {
    for (let at = text.indexOf(", "); at > 0; at = text.indexOf(", ", at + 1)) {
      const first = this.clause(text.slice(0, at), depth + 1);
      const second = first && this.clause(text.slice(at + 2), depth + 1);
      if (second)
        return this.blocks.ends[","].replace("{clause}", first) + " " + second;
    }
    return undefined;
  }
  framed(frame, state, clause, depth) {
    const words = {
      state: state === null ? "" : this.sentence(state, 1, depth + 1),
      clause: clause === null ? "" : this.clause(clause, depth + 1),
    };
    if (!frame || words.state === undefined || words.clause === undefined)
      return undefined;
    return frame.replace(/\{(state|clause)\}/g, (_, part) => words[part]);
  }
}

// One clause of random-text.js ("You can banish 1 monster from your GY;"), or undefined when it is not a block's.
export function translateBlockClause(text, table, tools) {
  const blocks = table.blocks;
  if (!blocks) return undefined;
  const [, bullet, body, end] =
    /^(● )?([\s\S]*?)(, then|, and if you do,|[:;.,])?$/.exec(text);
  if (!body) return undefined;
  // an effect of a list ("● Draw 1 card.") is often one the table has without its bullet
  const local =
    (bullet && tools.lookup(body)) || new Translator(table, tools).clause(body);
  if (local === undefined) return undefined;
  const closed = (blocks.ends[end] ?? "{clause}").replace("{clause}", local);
  const opened = /^[A-Z]/.test(body)
    ? closed.charAt(0).toLocaleUpperCase() + closed.slice(1)
    : closed;
  // the language's own contractions ("si il" is "s'il" in French)
  const fixed = (blocks.fixes || []).reduce(
    (words, [from, to]) => words.replace(new RegExp(from, "g"), to),
    opened,
  );
  return (bullet || "") + fixed;
}
