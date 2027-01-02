// What a mod's own CPU code (mods/mod-cpu-code.js) is told about one decision, and the check of its answer. Everything here
// is a plain copy: the code never gets the engine. Cards the deciding side cannot see have id 0 and no name, exactly as the
// game's own CPU knows them (engine/duel.js hiddenFrom). The names and values below are documented in
// docs/modding/MODDING.md ("Your own CPU"): mods rely on them, so add to them but never rename them.
import {
  OcgLocation as L,
  OcgMessageType as M,
  OcgResponseType as R,
  SelectBattleCMDAction as B,
  SelectIdleCMDAction as I,
} from "../../vendor/package/dist/index.js";

// Prompt type -> the question's `kind`. Prompts that are not listed stay with the game's CPU (sums, counters, sorting,
// naming a card).
const KINDS = {
  [M.SELECT_IDLECMD]: "main",
  [M.SELECT_BATTLECMD]: "battle",
  [M.SELECT_CHAIN]: "chain",
  [M.SELECT_EFFECTYN]: "effect",
  [M.SELECT_YESNO]: "yes_no",
  [M.SELECT_OPTION]: "option",
  [M.SELECT_POSITION]: "position",
  [M.SELECT_PLACE]: "zone",
  [M.SELECT_UNSELECT_CARD]: "pick",
  [M.ANNOUNCE_NUMBER]: "number",
  [M.SELECT_CARD]: "cards",
  [M.SELECT_TRIBUTE]: "tribute",
};
const CARD_KINDS = new Set(["cards", "tribute"]);

// Main Phase and Battle Phase answers: action -> what the move does, and the prompt's list its index points into.
const MAIN_ACTIONS = {
  [I.SELECT_SUMMON]: ["summon", "summons"],
  [I.SELECT_SPECIAL_SUMMON]: ["special_summon", "special_summons"],
  [I.SELECT_MONSTER_SET]: ["set_monster", "monster_sets"],
  [I.SELECT_SPELL_SET]: ["set_spell_trap", "spell_sets"],
  [I.SELECT_ACTIVATE]: ["activate", "activates"],
  [I.SELECT_POS_CHANGE]: ["change_position", "pos_changes"],
  [I.TO_BP]: ["battle_phase"],
  [I.TO_EP]: ["end_turn"],
};
const BATTLE_ACTIONS = {
  [B.SELECT_BATTLE]: ["attack", "attacks"],
  [B.SELECT_CHAIN]: ["activate", "chains"],
  [B.TO_M2]: ["main_phase_2"],
  [B.TO_EP]: ["end_turn"],
};

const ZONES = {
  [L.DECK]: "deck",
  [L.HAND]: "hand",
  [L.MZONE]: "monster",
  [L.SZONE]: "spell_trap",
  [L.GRAVE]: "graveyard",
  [L.REMOVED]: "banished",
  [L.EXTRA]: "extra",
};
// Zones whose cards the engine is asked for, so a card in them carries its current ATK and DEF.
const LIVE_ZONES = new Set([L.HAND, L.MZONE, L.SZONE, L.GRAVE, L.REMOVED]);
const FIELD_ZONES = new Set([L.MZONE, L.SZONE]);

// EDOPro position bits.
const POSITIONS = {
  1: "attack",
  2: "face_down_attack",
  4: "defense",
  8: "face_down_defense",
};
const FACE_UP = 1 | 4;
const ATTACK_POSITION = 1 | 2;
// EDOPro phase bits; every step of the Battle Phase counts as "battle".
const PHASES = {
  1: "draw",
  2: "standby",
  4: "main1",
  256: "main2",
  512: "end",
};

const sideOf = (player, me) => (player === me ? "me" : "opponent");

/** A card as the deciding player `me` knows it. */
function cardFacts(duel, card, me) {
  const live = LIVE_ZONES.has(card.location)
    ? duel.query(card.controller, card.location)[card.sequence] || card
    : card;
  const hidden = live.unseen || card.unseen || duel.hiddenFrom(me, card);
  const id = hidden ? 0 : Number(card.code) || 0;
  const printed = duel.cards.get(id);
  const position = live.position ?? card.position ?? 0;
  const onField = FIELD_ZONES.has(card.location);
  return {
    id,
    name: printed?.name || "",
    side: sideOf(card.controller, me),
    zone: ZONES[card.location] || "",
    slot: card.sequence,
    faceUp: !!(position & FACE_UP),
    attackPosition: card.location === L.MZONE && !!(position & ATTACK_POSITION),
    type: printed?.type || "",
    race: printed?.race || "",
    attribute: printed?.attribute || "",
    level: printed?.level || 0,
    atk: live.attack ?? printed?.atk ?? 0,
    def: live.defense ?? printed?.defense ?? 0,
    negated: onField && !!live.is_disabled,
    attacks: live.attack_count || 0,
  };
}

function sideFacts(duel, player, me) {
  const cards = (location) =>
    duel
      .query(player, location)
      .filter(Boolean)
      .map((card) =>
        cardFacts(duel, { controller: player, location, ...card }, me),
      );
  return {
    lp: duel.lp[player],
    hand: cards(L.HAND),
    monsters: cards(L.MZONE),
    spells: cards(L.SZONE),
    graveyard: cards(L.GRAVE),
    banished: cards(L.REMOVED),
    deck: duel.deckCount(player),
    extra: duel.query(player, L.EXTRA).filter(Boolean).length,
  };
}

// The prompt as the deciding player sees it. promptView leaves out the two lists of a pick-one-by-one prompt.
function visiblePrompt(duel, prompt) {
  const view = duel.promptView(prompt);
  if (prompt.type !== M.SELECT_UNSELECT_CARD) return view;
  const hide = (list) =>
    list.map((card) =>
      duel.hiddenFrom(prompt.player, card) ? { ...card, code: 0 } : card,
    );
  return {
    ...view,
    select_cards: hide(view.select_cards),
    unselect_cards: hide(view.unselect_cards),
  };
}

// The card an answer is about, from the list of the prompt its index points into.
function moveCard(prompt, response) {
  const list =
    prompt.type === M.SELECT_IDLECMD
      ? prompt[MAIN_ACTIONS[response.action]?.[1]]
      : prompt.type === M.SELECT_BATTLECMD
        ? prompt[BATTLE_ACTIONS[response.action]?.[1]]
        : prompt.type === M.SELECT_CHAIN
          ? prompt.selects
          : prompt.type === M.SELECT_UNSELECT_CARD
            ? [...prompt.select_cards, ...prompt.unselect_cards]
            : null;
  return response.index == null ? null : list?.[response.index] || null;
}

// What a move does, in one word a mod can compare.
function moveDoes(prompt, response) {
  switch (prompt.type) {
    case M.SELECT_IDLECMD:
      return MAIN_ACTIONS[response.action]?.[0] || "other";
    case M.SELECT_BATTLECMD:
      return BATTLE_ACTIONS[response.action]?.[0] || "other";
    case M.SELECT_CHAIN:
      return response.index == null ? "pass" : "activate";
    case M.SELECT_EFFECTYN:
    case M.SELECT_YESNO:
      return response.yes ? "yes" : "no";
    case M.SELECT_POSITION:
      return POSITIONS[response.position] || "other";
    case M.SELECT_UNSELECT_CARD:
      if (response.index == null) return "finish";
      return response.index < prompt.select_cards.length
        ? "select"
        : "unselect";
    default:
      return "choose";
  }
}

function moveFacts(duel, prompt, { label, response }, index) {
  const card = moveCard(prompt, response);
  const place = response.places?.[0];
  return {
    index,
    does: moveDoes(prompt, response),
    text: label,
    ...(card && { card: cardFacts(duel, card, prompt.player) }),
    ...(place && {
      side: sideOf(place.player, prompt.player),
      zone: ZONES[place.location],
      slot: place.sequence,
    }),
  };
}

const tributeWorth = (card) => card.release_param || 1;

// The cards of a "choose some cards" question; `worth` is how many Tributes one card counts for.
const selectableCards = (duel, prompt) =>
  prompt.selects.map((card, index) => ({
    index,
    ...cardFacts(duel, card, prompt.player),
    ...(prompt.type === M.SELECT_TRIBUTE && { worth: tributeWorth(card) }),
  }));

const sameAnswer = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The question for `prompt`, or null when this kind of decision stays with the game's CPU.
 * `gameAnswer` is the response the game's own CPU would give. Returns {question, moves}: `moves` are the engine's
 * answers, in the order of question.moves.
 */
export function cpuQuestion(duel, prompt, gameAnswer) {
  const kind = KINDS[prompt.type];
  if (!kind || (prompt.type === M.SELECT_PLACE && prompt.count > 1))
    return null;
  const me = prompt.player;
  const { decisionViewer, decisionQueries } = duel;
  duel.decisionViewer = me;
  duel.decisionQueries = new Map();
  try {
    // What the cards are chosen for, as an EDOPro HINTMSG number: 500 Tribute, 501 discard, 502 destroy...
    const hint = CARD_KINDS.has(kind) ? (duel.selectionHint ?? null) : null;
    const view = visiblePrompt(duel, prompt);
    const moves = CARD_KINDS.has(kind) ? [] : duel.choices(view);
    const index = moves.findIndex((move) =>
      sameAnswer(move.response, gameAnswer),
    );
    const question = {
      kind,
      text: duel.description(prompt.description ?? hint) || "",
      turn: duel.turn,
      phase: PHASES[duel.phase] || "battle",
      myTurn: duel.player === me,
      moves: moves.map((move, i) => moveFacts(duel, view, move, i)),
      me: sideFacts(duel, me, me),
      opponent: sideFacts(duel, 1 - me, me),
      chain: (duel.activeChain || []).map((link) => ({
        id: link.code,
        name: duel.name(link.code),
        side: sideOf(link.player, me),
      })),
      // The card whose effect is resolving, for a choice that effect asks for.
      source: duel.resolvingChain
        ? { id: duel.resolvingChain, name: duel.name(duel.resolvingChain) }
        : null,
      gameMove: CARD_KINDS.has(kind)
        ? [...(gameAnswer.indicies || [])]
        : index < 0
          ? null
          : index,
    };
    if (CARD_KINDS.has(kind))
      Object.assign(question, {
        cards: selectableCards(duel, view),
        min: prompt.min,
        max: prompt.max,
        hint,
      });
    return { question, moves: moves.map((move) => move.response) };
  } finally {
    duel.decisionViewer = decisionViewer;
    duel.decisionQueries = decisionQueries;
  }
}

// An answer to "cards" or "tribute": different cards from the list, as many as the question allows.
function cardsAnswer(prompt, answer) {
  if (!Array.isArray(answer))
    throw Error(`answer a list of card numbers, such as [0], not ${answer}`);
  const list = prompt.selects;
  if (
    new Set(answer).size !== answer.length ||
    !answer.every((i) => Number.isInteger(i) && i >= 0 && i < list.length)
  )
    throw Error(
      `[${answer}] must be different numbers from 0 to ${list.length - 1}`,
    );
  const tribute = prompt.type === M.SELECT_TRIBUTE;
  const reached = tribute
    ? answer.reduce((sum, i) => sum + tributeWorth(list[i]), 0)
    : answer.length;
  if (reached < prompt.min || answer.length > prompt.max)
    throw Error(
      `[${answer}] must choose ${prompt.min} to ${prompt.max} ${tribute ? "Tributes" : "cards"}`,
    );
  return {
    type: tribute ? R.SELECT_TRIBUTE : R.SELECT_CARD,
    indicies: [...answer],
  };
}

/** The engine's answer for what the code returned; throws with a reason the mod's maker can read. */
export function checkedAnswer(prompt, moves, answer) {
  if (typeof answer?.then === "function")
    throw Error("choose() must answer at once: it cannot be async");
  if (CARD_KINDS.has(KINDS[prompt.type])) return cardsAnswer(prompt, answer);
  if (!Number.isInteger(answer) || !moves[answer])
    throw Error(`${answer} is not a move: 0 to ${moves.length - 1} are`);
  return structuredClone(moves[answer]);
}
