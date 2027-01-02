// When "Chain sometimes" asks about each card (user, 2026-12-27: every card gets its own Chain sometimes setting).
// Writes android/web/src/generated/chain-moments.js: the hand-written groups of assets/data/chain-moments.json, and for
// every other card the moments its script and text say. Run it after a change to that file, the cards or their scripts:
//   runtime/ai/node.exe tools/chain_moments.mjs            (run tools/build_android.py --sync-only first)
//   runtime/ai/node.exe tools/chain_moments.mjs --list     also prints every card's moments
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "android/web/src/generated/chain-moments.js");
const readJson = (file) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

// Card type bits (TYPE_MONSTER, TYPE_SPELL, TYPE_TRAP, TYPE_QUICKPLAY, TYPE_CONTINUOUS).
const TYPE_MONSTER = 1;
const TYPE_SPELL = 2;
const TYPE_TRAP = 4;
const TYPE_QUICKPLAY = 0x10000;
const TYPE_CONTINUOUS = 0x20000;

// The defaults follow what players did in recorded duels (2026-12-27). They use Traps and Quick-Play Spells right after
// their own Summons too, but almost never on their own attacks, and seldom turn a Continuous Trap up in their own turn.
const FREE_MOMENTS = ["summon", "attack:theirs", "reply"];
const CONTINUOUS_MOMENTS = ["enemy_summon", "attack:theirs", "reply"];
const MONSTER_MOMENTS = ["enemy_summon", "attack", "reply"];
const THEIR_END = "end_phase:theirs";
// An ignition effect is offered in a chain window only right after its player's Summon (the old priority rule).
const IGNITION_MOMENT = "summon:mine";
// Breaker, Stealth Bird: the monster's own trigger resolves first, and its ignition effect is offered after that.
const AFTER_TRIGGER_MOMENT = "chain_end:mine";
// The event an effect answers -> its moment. Only cards that mix such an effect with one usable at any time need it.
const EVENT_MOMENTS = [
  [/PHASE_STANDBY/, "standby"],
  [/PHASE_END/, "end_phase"],
  [/PHASE_DRAW|EVENT_PREDRAW/, "draw_phase"],
  [/PHASE_BATTLE/, "battle_begin"],
  [/EVENT_(?:SUMMON|SPSUMMON|FLIP_SUMMON)$/, "summoning"],
  [/EVENT_(?:SUMMON|SPSUMMON|FLIP_SUMMON)_SUCCESS|EVENT_FLIP$/, "summon"],
  [/EVENT_ATTACK_ANNOUNCE|EVENT_BE_BATTLE_TARGET/, "attack"],
  [/EVENT_CHAINING|EVENT_BECOME_TARGET/, "chain"],
  [/EVENT_CHANGE_POS/, "position"],
  [/EVENT_(?:LEAVE_FIELD|DESTROYED)/, "destroyed"],
  [/EVENT_TO_GRAVE|EVENT_DISCARD/, "to_grave"],
  [/EVENT_(?:BATTLE_)?DAMAGE$/, "damage"],
  [/EVENT_RECOVER/, "recover"],
  [/EVENT_DRAW/, "draw"],
  [/EVENT_TO_HAND/, "search"],
  [
    /EVENT_(?:PRE_DAMAGE_CALCULATE|BATTLED|BATTLE_CONFIRM|BATTLE_START|DAMAGE_STEP_END|BATTLE_DESTROY(?:ED|ING))/,
    "damage_step",
  ],
];
const eventMoment = (code) =>
  EVENT_MOMENTS.find(([pattern]) => pattern.test(code))?.[1] || "any";

// The effects a script creates: [{type, code}]. A clone starts with its original's type and code.
export function scriptEffects(script) {
  const effects = [],
    byName = new Map();
  const lines = script.replace(/--.*$/gm, "").split("\n");
  for (const line of lines) {
    const made = /local (\w+)=(?:Effect\.CreateEffect\(|(\w+):Clone\(\))/.exec(
      line,
    );
    if (made) {
      const effect = { type: "", code: "", ...byName.get(made[2]) };
      byName.set(made[1], effect);
      effects.push(effect);
    }
    for (const [, name, field, value] of line.matchAll(
      /(\w+):Set(Type|Code)\(([^()]*)\)/g,
    )) {
      const effect = byName.get(name);
      if (effect) effect[field.toLowerCase()] = value.trim();
    }
  }
  return effects;
}

// True if a SetHintTiming in the script names TIMING_END_PHASE for the opponent's turn (its last argument).
const hintsTheirEnd = (script) =>
  [...script.matchAll(/SetHintTiming\(([^)]*)\)/g)].some(([, args]) =>
    /\bTIMING_END_PHASE\b/.test(args.split(",").at(-1)),
  );
// A card that changes ATK or DEF and can be used in the Damage Step.
const changesStats = (script) =>
  script.includes("EFFECT_FLAG_DAMAGE_STEP") &&
  (/CATEGORY_(?:ATK|DEF)CHANGE/.test(script) ||
    script.includes("StatChangeDamageStepCondition"));
const removesCards = (text) =>
  /(destroy|banish|return)/i.test(text) &&
  /(spell|trap|cards? on the field)/i.test(text);
const NAMED_PHASE =
  /\bduring (the |your |your opponent[’']s |either player[’']s |each |each player[’']s )?(draw|standby|end) phase\b/i;

// "During your Standby Phase: ..." -> "standby:mine": a Set Continuous Trap is turned face-up in time for its effect.
function namedPhase(text) {
  const found = NAMED_PHASE.exec(text);
  if (!found) return [];
  const phase = found[2].toLowerCase(),
    whose = (found[1] || "").toLowerCase();
  const turn = whose.startsWith("your opponent")
    ? ":theirs"
    : whose === "your "
      ? ":mine"
      : "";
  return [(phase === "standby" ? phase : `${phase}_phase`) + turn];
}

// The moments of a Spell or Trap that can be played at any time.
function freeMoments(card, script) {
  const { type } = card.data;
  if (type & TYPE_SPELL && !(type & TYPE_QUICKPLAY))
    // Only listed under Spell Sanctuary or Spell Ambush, which give Set Spells Quick-Play timing. The game's own ones
    // have hand-written groups; this is for a Spell that is not in one yet, and for the effects of face-up ones.
    return [...FREE_MOMENTS, THEIR_END];
  if (type & TYPE_TRAP && type & TYPE_CONTINUOUS)
    return [...CONTINUOUS_MOMENTS, THEIR_END, ...namedPhase(card.desc)];
  if (changesStats(script))
    // A Trap waits for the Damage Step, where a monster flipped by the attack can be chosen. Quick-Play Spells are used
    // at the attack: asked again in the Damage Step, players almost always passed.
    return type & TYPE_TRAP
      ? ["damage_start", "reply"]
      : ["summon:mine", "attack", "reply"];
  return removesCards(card.desc) || hintsTheirEnd(script)
    ? [...FREE_MOMENTS, THEIR_END]
    : FREE_MOMENTS;
}

// A monster's own trigger when it is Summoned or flipped face-up.
const triggersOnArrival = ({ type, code }) =>
  /EFFECT_TYPE_FLIP/.test(type) ||
  (/EFFECT_TYPE_SINGLE/.test(type) &&
    /TRIGGER/.test(type) &&
    /EVENT_(?:SUMMON|SPSUMMON|FLIP_SUMMON)_SUCCESS|EVENT_FLIP$/.test(code));

// Moments of a group of effects: those usable at any time by `free`, the others by the event they answer. The core
// lists an event effect only right after its event, so a card with nothing else always asks.
function effectMoments(effects, free, ignition = [IGNITION_MOMENT]) {
  if (!effects.length) return null;
  const isFree = ({ type, code }) =>
    /IGNITION/.test(type) || !code || /EVENT_FREE_CHAIN/.test(code);
  if (!effects.some(isFree)) return ["any"];
  const moments = effects.flatMap((effect) =>
    /IGNITION/.test(effect.type)
      ? ignition
      : isFree(effect)
        ? free
        : [eventMoment(effect.code)],
  );
  return [...new Set(moments)];
}

// {activate, effect}: a card's moments from its script and text; null where it has nothing to chain.
export function derivedRule(card, script) {
  const effects = scriptEffects(script),
    monster = card.data.type & TYPE_MONSTER;
  // A Union Monster's equip effect is made by a helper, not in the card's own script.
  if (script.includes("aux.AddUnionProcedure("))
    effects.push({ type: "EFFECT_TYPE_IGNITION", code: "" });
  const free = freeMoments(card, script);
  const played = effects.filter(({ type }) => /TYPE_ACTIVATE/.test(type));
  // aux.AddEquipProcedure and the like make the activation themselves.
  const helper = !played.length && /\baux\.Add\w*Procedure\(/.test(script);
  return {
    activate: monster
      ? null
      : effectMoments(helper ? [{ type: "", code: "" }] : played, free),
    effect: effectMoments(
      effects.filter(({ type }) => /QUICK_O|TRIGGER_O|IGNITION/.test(type)),
      monster ? MONSTER_MOMENTS : free,
      effects.some(triggersOnArrival)
        ? [IGNITION_MOMENT, AFTER_TRIGGER_MOMENT]
        : [IGNITION_MOMENT],
    ),
  };
}

// Card name -> its hand-written {activate, effect}; a name twice or a name the game does not have is an error.
function handRules(groups, cards) {
  const names = new Set(cards.map((card) => card.name)),
    rules = new Map();
  for (const group of groups)
    for (const name of group.cards) {
      if (!names.has(name)) throw new Error(`No card is named "${name}".`);
      if (rules.has(name)) throw new Error(`"${name}" is in two groups.`);
      rules.set(name, {
        activate: group.activate?.split(" "),
        effect: group.effect?.split(" "),
      });
    }
  return rules;
}

// Every chainable card's {card, activate, effect}; the hand-written part replaces that part of the derived rule.
export function chainRules(cards, scripts, groups) {
  const byHand = handRules(groups, cards),
    rules = [];
  for (const card of cards) {
    const derived = derivedRule(card, scripts[`c${card.id}.lua`] || "");
    const hand = byHand.get(card.name) || {};
    const activate = hand.activate || derived.activate,
      effect = hand.effect || derived.effect;
    if (activate || effect) rules.push({ card, activate, effect });
  }
  return rules;
}

// The generated module: cards with the same moments share one row, [activate, effect, [card IDs]].
export function moduleText(rules) {
  const rows = new Map();
  for (const { card, activate, effect } of rules) {
    const key = JSON.stringify([
      (activate || []).join(" "),
      (effect || []).join(" "),
    ]);
    rows.set(key, [...(rows.get(key) || []), Number(card.id)]);
  }
  const lines = [...rows]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, ids]) => {
      ids.sort((a, b) => a - b);
      return `${key.slice(0, -1)},[${ids.join(",")}]],`;
    });
  return `// Generated by tools/chain_moments.mjs: [moments to play the card, moments of its effect, card IDs]. Don't edit.
export const CHAIN_RULES=[
${lines.join("\n")}
];
`;
}

// The game's cards with their rules, from the synced web files and the hand-written groups.
export function gameRules() {
  const content = readJson("android/web/public/content.json"),
    scripts = readJson("android/web/public/scripts.json");
  const cards = [...content.cards, ...(content.tokenCards || [])];
  const { groups } = readJson("assets/data/chain-moments.json");
  return chainRules(cards, scripts, groups);
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const rules = gameRules();
  if (process.argv.includes("--list"))
    for (const { card, activate, effect } of rules)
      console.log(
        `${card.name}: ${activate?.join(" ") || "-"} | ${effect?.join(" ") || "-"}`,
      );
  fs.writeFileSync(OUT, moduleText(rules));
  console.log(`${rules.length} cards written to ${path.relative(ROOT, OUT)}`);
}
