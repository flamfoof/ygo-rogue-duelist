// Draft Duels (online, 2 or 4 players): the screens and the client side of the rooms Worker's DraftRegistry. Imported by mobile.js.
// It extends CollectorUI (collector-ui.js), which supplies the room hub link, duels, the clock and the shared window helpers.
// The screen is chosen by this.mode (characters, join, waiting, picking, decided, editor, result, siding, paused, reconnect, duel);
// the room itself has room.phase (waiting, drafting, picking, decided, siding, duel, complete).
import { clearDuelEmotes } from "../duel/duel-emotes.js";
import { roomCodeControl } from "../multiplayer/room-code.js";
import {
  draftRejoinLink,
  readDraftRejoinLink,
  validDraftSeat,
} from "./draft-rejoin.js";
import {
  draftCharacterSelect,
  draftBlocked,
  draftCharacterOpen,
} from "./draft-character-select.js";
import { pickRandomCharacter } from "../multiplayer/random-character.js";
import { CollectorUI, wire } from "../collector/collector-ui.js";
import {
  answerOnslaughtDuel,
  followOnslaughtDuel,
  rollForSeats,
  surrenderOnslaughtDuel,
  updateOnslaughtDuel,
} from "../onslaught/onslaught-client.js";
import {
  onslaughtHostNote,
  onslaughtPlayersChosen,
  ONSLAUGHT_HOST_ROWS,
  ONSLAUGHT_HOST_SETTINGS,
  onslaughtDecidedMarkup,
  onslaughtHostBody,
  onslaughtRulesLine,
  onslaughtSeats,
  onslaughtStanding,
  seatName,
  seatMark,
  onslaughtAwayMarkup,
} from "../onslaught/onslaught-lobby.js";
import {
  INCOMPATIBLE_TITLE,
  incompatibleButton,
  incompatibleMarkup,
} from "../onslaught/onslaught-incompatible.js";
import { midpointMarkup } from "../onslaught/onslaught-midpoint.js";
import {
  CHANGED_HINT,
  relicWords,
} from "../onslaught/onslaught-relic-words.js";
import {
  keepFreeChoices,
  rewardsMarkup,
  standingsMarkup,
  wireRewards,
} from "../onslaught/onslaught-rewards.js";
import { drawScreenClock, keepScroll } from "../onslaught/onslaught-screen.js";
import {
  cardLimitMark,
  listNewsMarkup,
  roomLists,
} from "../onslaught/onslaught-bans.js";
import {
  copyLimit,
  listErrors,
  withinLists,
} from "../onslaught/onslaught-lists.js";
import {
  leaveShopkeeper,
  markChange,
  pokeShopkeeper,
  purchase,
  purchaseShow,
  rerollShow,
  shopMarkup,
  toggleMark,
  wireShop,
} from "../onslaught/onslaught-shop.js";
import {
  drawOnslaughtHud,
  removeOnslaughtHud,
} from "../onslaught/onslaught-hud.js";
import { hexAction, hexMarkup } from "../onslaught/onslaught-hex-panel.js";
import {
  acceptSave,
  addSavedButton,
  markViewer,
  renderSaveScreen,
  saveAction,
  trackSaveState,
} from "../onslaught/onslaught-save.js";
import {
  onslaughtDeckErrors,
  usablePool,
} from "../onslaught/onslaught-cards.js";
import {
  duelNotice,
  rotatingDecidedMarkup,
  rotatingGoal,
  rotatingRules,
  rotatingResultMarkup,
  rotatingSeats,
  rotatingStanding,
} from "./rotating-lobby.js";
import { drawRotatingHud, showWatcherEmote } from "./rotating-hud.js";
import { ownedBefore } from "../packs/pack-opening.js";
import {
  validateDraftDeck,
  randomAllowance,
  isRandomId,
  roomSize,
  isTeamRoom,
  teamOf,
  teamSeats,
  teamRelics,
  duelOrder,
  duelMap,
  draftClockTurns,
  autoDraftDeck,
  hasTournamentRules,
  tournamentRules,
  advancedRules,
  hasAdvancedRules,
  offerCounts,
  WIN_TARGETS,
  BOOSTER_COUNTS,
  START_LPS,
  offerColumns,
} from "../collector/collector-rules.js";
import { replayVersion } from "../generated/replay-version.js";
import { roomVersion } from "../mods/mod-loader.js";
import { shareMods } from "./draft-mods.js";
import { relicImage, relicArtwork } from "../cosmetics/ui-art.js";
import { relicCard } from "../relics/relic-inspect.js";
import {
  deckKindsMarkup,
  extraDeckMarkup,
  deckTraitsLine,
} from "../deck/deck-counts.js"; // 50K survey, Dec 10: deckTraitsLine
import {
  deckOrder,
  deckToolbar,
  deckCardsArea,
  deckCardButton,
  wireDeckToolbar,
  resetDeckFilters,
  updateDeckSplit,
} from "../deck/deck-editor-view.js";
import {
  savedDeckSort,
  savedDeckStatus,
} from "../deck/deck-sort-preference.js";
import { deckReadyFeedback } from "../duel/selection-feedback.js";
import { saveDeckScroll, restoreDeckScroll } from "../cards/card-search.js";
import { isExtraDeckCard } from "../engine/extra-deck.js";
import { frameLevelName } from "../relics/feedback-ui.js";
import { DECK_TYPE_TABS } from "../deck/deck-editor-view.js";
import { RANDOM_PACK } from "../cards/random-cards.js";
import { alternateUnlocked } from "../campaign/difficulty-preference.js";
import {
  listingBody,
  listingFields,
  RoomBrowser,
} from "../multiplayer/room-list.js";
import {
  closeOutEditor,
  pressInOutEditor,
} from "../onslaught/onslaught-out-editor.js";
import { syncOnlineChat, chatSlot } from "../multiplayer/online-chat.js";
import {
  draftStarter,
  loadoutStarter,
  STARTER_RANDOM,
  STARTER_RANDOM_POOL,
} from "./draft-starters.js";
import { QuickMatch } from "../multiplayer/quick-match.js";
import { DeckActivity } from "./deck-activity.js";
import { draftName, playerLabel } from "./draft-nickname.js";
import {
  draftRating,
  noteDraftSet,
  ratingBadge,
  ratingChange,
} from "./draft-rating.js";
import { playRelicFusion } from "../relics/relic-fusion-fx.js";
import { playUISound } from "../audio/ui-sounds.js";
// The deck editor works like solo and Tag (Discord 2026-11-13): same sorts, Deck status, split view and ATK/DEF.
// DECK_SEARCH: the key under which the deck editor's card search is remembered (card-search.js).
const DRAFT_DECK_SORTS = [
    "Newest",
    "Default",
    "Name",
    "Type",
    "Attribute",
    "ATK",
    "DEF",
    "Level",
    "Randomized",
    "Oldest",
  ],
  DECK_SEARCH = "online-draft-deck";
// How long the resize listener waits before checking the split view again.
const RESIZE_DEBOUNCE_MS = 200;
// assets/sfx sound the players in a room hear when someone joins it (as Tag rooms, tag-session.js).
const PLAYER_JOINED_SOUND = "reward-ding";
// A seat counts as connected when the Worker saw it this recently.
const SEEN_WITHIN_MS = 15000;
// How long a Worker request may take.
const REQUEST_TIMEOUT_MS = 15000;
// Pointer travel (px) that turns a press on a 2v2 slot into a drag.
const DRAG_START_PX = 8;
// Main Deck minimum of a full deck (outside the draft loop and from the third draft on).
const FULL_DECK_MIN = 40;
// What each draft adds to the minimum until then (draft-pool.mjs DECK_MINIMUM_STEP).
const DECK_MIN_STEP = 10;
// Wins the goal grows by when every player votes to continue the match.
const GOAL_STEP = 3;
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
// Small helper for the buttons of this screen: data-collector="<action>" is routed to DraftUI.action().
const button = (label, action, attrs = "") =>
  `<button data-collector="${action}" ${attrs}>${label}</button>`;
// Draft loop (rooms Worker DraftRegistry, 2026-11-13): duel → Draft Screen → boosters → deck editor → next duel.
// `draft:2` asks the Worker for loop rules; rooms of older clients keep best of three. `draft:3` (2026-11-15) also
// understands "No relics" rooms (room.noRelics), which the Worker refuses to clients below 3.
// `draft:4` (2026-11-16) builds Random Pack boosters from the room's seeds and plays second loadouts.
// `draft:5` (2026-11-26) plays 2v2 rooms: four players, two teams, one tag duel (room.size 4, collector-rules.js).
// 2v2 is a normal host option (user, 2026-11-26: "it should just be a selectable option in draft duels"); the host's
// last choice is kept in localStorage (TEAM_KEY).
// `draft:6` (2026-12-01) knows "Starter relics" rooms (room.starterRelics): when the draft starts the Worker adds each
// player's starter relic to room.relics (draft-starters.js). An older Worker ignores the option; the room then has none.
// `draft:7` (2026-12-19) knows tournament rules (room.deckTime, turnLimit, allowance, timeoutDuel; collector-rules.js
// tournamentRules). The Worker keeps them only for protocol 7 and refuses older joiners.
// Hosting (user, 2026-12-19): the Draft screen has only Quick Match, Join and Host. Host opens a window with the room
// settings, which start from Quick Match's every time (QUICK_SETTINGS); nothing is remembered between rooms.
// `draft:9` (2026-12-23) knows advanced settings (room.wins, relicOffer, packOffer, boosters, pickTime, lp, noFusions,
// relicRounds; collector-rules.js advancedRules). The Host window keeps them in a collapsed "Advanced settings" section,
// and the tournament rules fold away too (hostOpen); both start folded every time the window opens.
// `draft:10` plays Draft Onslaught rooms (one duel for everyone), `draft:11` Rotating 1v1 rooms (room.rotating);
// `draft:12` plays both with four players too.
// `draft:13` (2027-01-01) reports deck changes for the Quick Match AFK check (deck-activity.js).
const DRAFT_PROTOCOL = 13;
const QUICK_SETTINGS = Object.freeze({
  size: 2,
  // Only for the modes of three or four (ONSLAUGHT, ROTATING).
  players: 3,
  relics: true,
  starters: false,
  deckTime: 0,
  turnLimit: 0,
  allowance: 300000,
  timeoutDuel: false,
  // Advanced settings; relicOffer / packOffer 0 = the room's default (players + 1).
  wins: 3,
  relicOffer: 0,
  packOffer: 0,
  boosters: 3,
  pickTime: 0,
  lp: 8000,
  noFusions: false,
  relicRounds: 0,
  ...ONSLAUGHT_HOST_SETTINGS,
});
// The Host window's Mode choices besides the room sizes 2 and 4 (2v2); both let the host choose the players.
const ONSLAUGHT = "onslaught";
const ROTATING = "rotating";
const roomPlayers = ({ size, players }) =>
  Number.isInteger(size) ? size : players;
const PLAYERS_ROW = [
  "players",
  "Players",
  [
    [3, "3 players"],
    [4, "4 players"],
  ],
];
// Settings a rotating room has no use for (rotating-room.mjs drops them).
const NOT_ROTATING = new Set(["wins", "timeoutDuel"]);
// Advanced rows that need relics on.
const RELIC_ONLY = new Set([
  "starters",
  "relicOffer",
  "noFusions",
  "relicRounds",
]);
// [key, label, options] or, for the offer sizes, a function of the room size.
const offerOptions = (size) =>
  offerCounts(size).map((n, i) => [i ? n : 0, String(n)]);
const ADVANCED_ROWS = [
  ["wins", "Wins to take the match", WIN_TARGETS.map((n) => [n, String(n)])],
  ["relicOffer", "Relics on each Draft Screen", offerOptions],
  ["packOffer", "Packs on each Draft Screen", offerOptions],
  ["boosters", "Boosters per pack", BOOSTER_COUNTS.map((n) => [n, String(n)])],
  [
    "pickTime",
    "Pick timer",
    [
      [0, "No limit"],
      [30000, "30 sec"],
      [60000, "1 min"],
      [120000, "2 min"],
    ],
  ],
  ["lp", "Starting LP", START_LPS.map((n) => [n, String(n)])],
  [
    "relicRounds",
    "Draft Screens with relics",
    [
      [0, "All"],
      [1, "First 1"],
      [2, "First 2"],
      [3, "First 3"],
      [5, "First 5"],
    ],
  ],
  [
    "noFusions",
    "Relic fusions",
    [
      [false, "On"],
      [true, "Off"],
    ],
  ],
];
const HOST_ROWS = [
  [
    "size",
    "Mode",
    [
      [2, "1v1"],
      [4, "2v2"],
      [ONSLAUGHT, "Draft Onslaught (3-4 players)"],
      [ROTATING, "Rotating 1v1 (3-4 players)"],
    ],
  ],
  [
    "relics",
    "Relics",
    [
      [true, "On"],
      [false, "Off"],
    ],
  ],
  [
    "starters",
    "Starter relics",
    [
      [false, "Off"],
      [true, "On"],
    ],
  ],
];
const TOURNAMENT_ROWS = [
  [
    "deckTime",
    "Deck building time",
    [
      [0, "No limit"],
      [300000, "5 min"],
      [600000, "10 min"],
      [900000, "15 min"],
    ],
  ],
  [
    "turnLimit",
    "Turn limit",
    [
      [0, "None"],
      [20, "20 turns"],
      [30, "30 turns"],
      [40, "40 turns"],
      [120, "120 turns"],
    ],
  ],
  [
    "allowance",
    "Reconnect time",
    [
      [300000, "5 min"],
      [600000, "10 min"],
      [900000, "15 min"],
    ],
  ],
  [
    "timeoutDuel",
    "Turn timer runs out",
    [
      [false, "Lose the match"],
      [true, "Lose the duel"],
    ],
  ],
];
const clockText = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
// this.duelist is this player's saved record { id, token, character, variant, name, pool, deck, draftDeck, packs, packIds, ... };
// it is kept in localStorage under this.storageKey so a closed game can reconnect to the room.
export class DraftUI extends CollectorUI {
  constructor(options) {
    super({ ...options, validateDeck: validateDraftDeck });
    this.isDraft = true;
    this.storageKey = "ygo-draft-session-v1";
    this.python = options.backend;
    this.installHold();
    this.installSlotDrag();
    this.deckFilter = "All";
    this.hostSettings = { ...QUICK_SETTINGS };
    this.deckSort = savedDeckSort(DRAFT_DECK_SORTS);
    this.deckStatus = savedDeckStatus();
    if (this.deckStatus === "Marked") this.deckStatus = "First";
    this.deckSplit = 0;
    if (typeof window !== "undefined") {
      let timer = 0;
      this.onResize = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (this.alive && (this.mode === "editor" || this.outEditor))
            this.checkDeckSplit();
        }, RESIZE_DEBOUNCE_MS);
      };
      window.addEventListener("resize", this.onResize, { passive: true });
    }
    // The Main Deck minimum grows 20 → 30 → 40 with each draft (draft-pool.mjs minDeckFor).
    this.validateDeck = (deck, pool, cards) => [
      ...validateDraftDeck(deck, pool, cards, this.minDeck(), this.randomOk()),
      ...onslaughtDeckErrors(deck, this.ownCards()),
      ...listErrors(deck, roomLists(this), this.listedName),
    ];
    this.backend = async (action, payload) => {
      if (action === "collector-draft") {
        this.duelist.draftDeck = structuredClone(payload.deck);
        this.save();
        this.noteDeckChange();
        return { duelists: [this.duelist] };
      }
      throw Error("Unsupported draft operation.");
    };
  }
  // The cards only a three-player room has (onslaught/onslaught-cards.js), and every card this room can use.
  ownCards() {
    return (this.room?.onslaught && this.content.onslaughtCards) || [];
  }
  roomCards() {
    return [...this.content.cards, ...this.ownCards()];
  }
  // Smallest Main Deck allowed this round (the room says; 40 outside the draft loop). A player who is out of the duel
  // already builds for the next round.
  minDeck() {
    if (!this.room?.loop) return FULL_DECK_MIN;
    const min = this.room.minDeck || FULL_DECK_MIN;
    return this.outEditor ? Math.min(FULL_DECK_MIN, min + DECK_MIN_STEP) : min;
  }
  // Where the deck editor is drawn.
  get editorRoot() {
    return this.outEditor || this.root;
  }
  press(action, element) {
    if (!pressInOutEditor(this, action, element)) super.press(action, element);
  }
  // The Worker's clock.
  serverNow() {
    return Date.now() + (this.serverOffset || 0);
  }
  // AFK check of Quick Match (deck-activity.js): only rooms with room.idleTime report deck changes.
  deckActivity() {
    const phase = `${this.room?.code}:${this.room?.round || 0}`;
    this.activity ??= new DeckActivity(() => this.api("edit"));
    if (this.activity.phase !== phase) this.activity.reset(phase);
    return this.activity;
  }
  noteDeckChange() {
    if (this.room?.phase === "drafting" && this.room.idleTime) {
      this.deckActivity().note(this.serverNow());
      this.drawDeckClock();
    }
  }
  // Deck-building time (tournament rule room.deckTime): a clock over every screen of the draft (boosters, editor, lobby).
  // At 0:00 the client readies itself with its deck, filled up from the pool where it is short (autoDraftDeck); the
  // Worker does the same a little later for a client that could not (collector.mjs deckTimeUp).
  // Pick timer (advanced setting room.pickTime, 2026-12-23): the same clock counts down each pick on the Draft Screen; the
  // Worker picks for a player whose time ran out (collector.mjs pickTimeUp), so the client only shows it.
  drawDeckClock() {
    const r = this.room,
      picking =
        this.alive && r?.phase === "picking" && r.pickUntil
          ? r.pickOrder?.find((s) => !r.picks?.[s])
          : undefined,
      until =
        picking !== undefined
          ? r.pickUntil
          : this.alive &&
              r?.phase === "drafting" &&
              r.draftUntil &&
              !r.ready?.[this.seat]
            ? r.draftUntil
            : 0;
    let el = document.getElementById("draft-deck-clock");
    if (this.alive && r?.phase === "midpoint" && r.pickUntil) {
      el?.remove();
      drawScreenClock(
        this.root,
        r.pickUntil - (Date.now() + (this.serverOffset || 0)),
      );
      return;
    }
    if (this.alive && r?.phase === "shopping") {
      const { until: closes } = r.onslaught.shop;
      drawScreenClock(
        this.root,
        closes - (Date.now() + (this.serverOffset || 0)),
      );
    }
    if (picking !== undefined) {
      const left = until - (Date.now() + (this.serverOffset || 0));
      if (r.onslaught) {
        el?.remove();
        drawScreenClock(this.root, left);
        return;
      }
      if (!el) {
        el = document.createElement("div");
        el.id = "draft-deck-clock";
        el.setAttribute("role", "timer");
        document.body.append(el);
      }
      el.classList.toggle("low", left <= 10000);
      const text = `${picking === this.seat ? "Your pick" : "Pick timer"} · ${clockText(left)} left`;
      if (el.textContent !== text) el.textContent = text;
      return;
    }
    if (!until) {
      el?.remove();
      this.drawAway();
      return;
    }
    const left = until - (Date.now() + (this.serverOffset || 0));
    if (!el) {
      el = document.createElement("div");
      el.id = "draft-deck-clock";
      el.setAttribute("role", "timer");
      document.body.append(el);
    }
    const activity = this.deckActivity(),
      now = this.serverNow();
    activity.report(now);
    const afk = activity.warning(r, this.seat, now);
    el.classList.toggle("low", left <= 60000 || afk !== null);
    const text =
      afk !== null && afk < left
        ? `AFK? Change a card or press Ready · ${clockText(afk)} left`
        : `Deck building · ${clockText(left)} left`;
    if (el.textContent !== text) el.textContent = text;
    this.drawAway();
    const key = r.code + ":" + (r.round || 0);
    if (left <= 0 && this.deckTimeUp !== key) {
      this.deckTimeUp = key;
      this.enqueue(() => this.autoReady());
    }
  }
  // A player who left during the first draft (room.left, collector.mjs LEFT_GRACE): their seat card says Away and how long
  // the room waits for them. Only those few labels change each second.
  seatState(r, i, drafting) {
    const until = r.left?.[i];
    if (until != null)
      return `<small class="draft-away" data-away-until="${+until}">${this.awayText(until)}</small>`;
    return `<small>${r.ready?.[i] ? "Ready" : drafting ? "Building deck" : "Not ready"}</small>`;
  }
  awayText(until) {
    return `Away · ${clockText(until - (Date.now() + (this.serverOffset || 0)))}`;
  }
  drawAway() {
    for (const el of this.root?.querySelectorAll?.("[data-away-until]") || []) {
      const text = this.awayText(+el.dataset.awayUntil);
      if (el.textContent !== text) el.textContent = text;
    }
  }
  // Leaving before the first duel: the host cancels the room; anyone else leaves the lobby (their seat opens again) or,
  // during the first draft, keeps their seat for the reconnect time (room.allowance, 5 minutes unless the host set more).
  leaveEarly() {
    const r = this.room;
    if (!r?.rejoin || this.seat === 0 || r.phase !== "drafting" || r.game > 0)
      return false;
    this.dialog(
      "Leave the room?",
      `<p>Your seat is kept for ${this.reconnectMinutes()} minutes. Reopen Draft Duels to come back to it; if you don't, the room closes for everyone.</p>${button("Leave and reconnect later", "step-away")}${button("Cancel room", "cancel-room")}`,
    );
    return true;
  }
  async autoReady() {
    const r = this.room;
    if (r?.phase !== "drafting" || r.ready?.[this.seat] || !this.duelist)
      return;
    this.closePacks?.();
    this.closePacks = null;
    // Banned and limited cards first: the Deck then fills up with others.
    this.picked = this.pickedFromDeck();
    const current = this.deckFromPicked();
    const deck = autoDraftDeck(
      current,
      usablePool(
        current,
        withinLists(this.duelist.pool, roomLists(this), this.listedName),
        this.ownCards(),
      ),
      this.roomCards(),
      this.minDeck(),
      this.randomOk(),
    );
    this.duelist.draftDeck = deck;
    this.save();
    await this.sync(await this.api("deck", { deck }));
    const result = await this.api("ready");
    this.mode = "waiting";
    await this.accept(result);
    this.schedule();
    this.dialog(
      "Deck building time is up",
      "<p>Your deck was kept as it was, filled up from your card pool where it was short, and you are ready for the duel.</p>",
    );
  }
  // How long the player has to come back after leaving: 5 minutes, 3 in a Quick Match, or the host's setting.
  reconnectMinutes() {
    return (this.room?.allowance || QUICK_SETTINGS.allowance) / 60000;
  }
  reconnectNote(saved) {
    return `${saved} Reopen Draft Duels within ${this.reconnectMinutes()} minutes to continue.`;
  }
  // The tournament rules a room plays with, in one line (lobby, Draft Screen, Host window).
  rulesLine(r) {
    const parts = [];
    if (r.deckTime) parts.push(`Deck building ${r.deckTime / 60000} min`);
    if (r.idleTime) parts.push(`AFK limit ${r.idleTime / 60000} min`);
    if (r.turnLimit) parts.push(`Turn limit ${r.turnLimit}`);
    if (r.allowance) parts.push(`Reconnect time ${r.allowance / 60000} min`);
    if (r.timeoutDuel) parts.push("Turn timer loses the duel");
    return parts.join(" · ");
  }
  hostMarkup() {
    const s = this.hostSettings,
      character = this.selectedCharacter ?? this.content.playable[0],
      starter = this.starterIcon(
        this.starterKey(character, this.variantFor(character)),
      );
    const row = ([key, label, choices]) => {
      const off = RELIC_ONLY.has(key) && !s.relics,
        options =
          typeof choices === "function" ? choices(roomPlayers(s)) : choices;
      return `<div class="draft-host-row${off ? " off" : ""}"><span>${label}</span><div class="draft-host-choices">${options.map(([value, text]) => `<button type="button" data-collector="host-set" data-key="${key}" data-value='${JSON.stringify(value)}' aria-pressed="${s[key] === value}" ${off ? "disabled" : ""}>${text}</button>`).join("")}${key === "starters" && s.relics && s.starters && starter ? `<span class="draft-relic-set">${starter}</span>` : ""}</div></div>`;
    };
    // A folding section (user, 2026-12-23): its header says how many of its settings differ from Quick Match.
    const fold = (name, title, rows, note) => {
      const open = !!this.hostOpen?.[name],
        changed = rows.filter(([key]) => s[key] !== QUICK_SETTINGS[key]).length;
      return `<section class="draft-host-fold${open ? " open" : ""}"><button type="button" class="draft-host-fold-head" data-collector="host-fold" data-fold="${name}" aria-expanded="${open}"><span class="draft-host-fold-arrow" aria-hidden="true"></span><span>${title}</span>${changed ? `<small>${changed === 1 ? "1 changed" : `${changed} changed`}</small>` : ""}</button>${open ? `<div class="draft-host-group">${rows.map(row).join("")}</div>${note}` : ""}</section>`;
    };
    // Draft Onslaught has its own settings; tournament rules and advanced settings are not offered.
    if (s.size === ONSLAUGHT) {
      const rows = [
        HOST_ROWS[0],
        PLAYERS_ROW,
        ...HOST_ROWS.filter(([key]) => key === "relics"),
        ...ONSLAUGHT_HOST_ROWS,
      ];
      return `<div class="draft-host-window"><div class="draft-host-group">${rows.map(row).join("")}<div class="draft-host-row"><span>Room list</span><div class="draft-host-choices">${listingFields()}</div></div></div>${onslaughtHostNote(s)}${incompatibleButton()}<div class="draft-host-actions">${button("Reset to Quick Match", "host-reset")}${button("Host room", "host-confirm", 'class="primary"')}</div></div>`;
    }
    const rotating = s.size === ROTATING,
      offered = (rows) =>
        rotating ? rows.filter(([key]) => !NOT_ROTATING.has(key)) : rows,
      mainRows = [
        HOST_ROWS[0],
        ...(rotating ? [PLAYERS_ROW] : []),
        ...HOST_ROWS.slice(1),
      ];
    return `<div class="draft-host-window"><div class="draft-host-group">${mainRows.map(row).join("")}<div class="draft-host-row"><span>Room list</span><div class="draft-host-choices">${listingFields()}</div></div></div>${rotating ? `<p class="draft-host-note">${rotatingRules(s.players)}</p>` : ""}${fold("tournament", "Tournament rules", offered(TOURNAMENT_ROWS), '<p class="draft-host-note">Turn limit: when the last turn ends, the duelist with more LP wins; equal LP is a draw. Deck building time: at 0:00 your deck is filled up from your card pool and you are ready.</p>')}${fold("advanced", "Advanced settings", offered(ADVANCED_ROWS), '<p class="draft-host-note">Pick timer: when it runs out, a random relic and pack still available are picked for you. Draft Screens past the relic ones offer packs only.</p>')}<div class="draft-host-actions">${button("Reset to Quick Match", "host-reset")}${button("Host room", "host-confirm", 'class="primary"')}</div></div>`;
  }
  // The advanced settings a room plays with, in one line (lobby, Draft Screen).
  advancedLine(r) {
    const parts = [];
    if (r.wins) parts.push(`First to ${r.wins} wins`);
    if (r.relicOffer) parts.push(`${r.relicOffer} relics per Draft Screen`);
    if (r.packOffer) parts.push(`${r.packOffer} packs per Draft Screen`);
    if (r.boosters) parts.push(`${r.boosters} boosters per pack`);
    if (r.pickTime) parts.push(`Pick timer ${clockText(r.pickTime)}`);
    if (r.lp) parts.push(`Starting LP ${r.lp}`);
    if (r.relicRounds)
      parts.push(
        r.relicRounds === 1
          ? "Relics on the first Draft Screen only"
          : `Relics on the first ${r.relicRounds} Draft Screens`,
      );
    if (r.noFusions) parts.push("No relic fusions");
    return parts.join(" · ");
  }
  // Opens the Host window, or redraws it in place while it is open. A closed #modal keeps its last window's HTML, so
  // only an open one counts.
  showHostWindow() {
    const box = document.querySelector("#modal[open] .draft-host-window");
    if (box) box.outerHTML = this.hostMarkup();
    else this.dialog("Host a room", this.hostMarkup());
  }
  // Random Packs draw their pictures first (hat), so the pack screen's closer arrives as a promise.
  // openPacks() may return a function that closes the pack screen, or a promise of one; this keeps this.closePacks usable meanwhile.
  packCloser(result) {
    if (typeof result?.then !== "function") return result;
    // Stands in as this.closePacks until the real closer arrives (compared by identity below).
    const wait = () => {};
    result
      .then((close) => {
        if (this.closePacks === wait && typeof close === "function")
          this.closePacks = close;
      })
      .catch((error) => console.warn("Pack opening:", error));
    return wait;
  }
  // Random Pack cards follow the Worker's rule: one copy each, from this seat's own boosters.
  // Random Pack copies this seat may use (validateDraftDeck needs it), or null before a seat is known.
  randomOk() {
    const seat = this.seat ?? -1,
      count = this.room?.players?.[seat]?.random?.length || 0;
    return seat >= 0 ? randomAllowance(seat, count) : null;
  }
  // Second loadout (2026-11-16): unlocked like in solo and Tag (Challenge LVL 2 or LVL -1); Randomizer included.
  // Copycat starts on its Randomizer, the only loadout Draft allows for it.
  // Which loadout (0 first, 1 second) the player picked for a character; 0 while the second loadout is locked.
  variantFor(character) {
    const characterInfo = this.content.characters[character];
    return characterInfo?.alternate &&
      alternateUnlocked(this.profile, character)
      ? (this.variants?.[character] ?? (characterInfo.copycat ? 1 : 0))
      : 0;
  }
  // Stores this.duelist in localStorage so the room can be rejoined.
  save() {
    localStorage.setItem(this.storageKey, JSON.stringify(this.duelist));
  }
  // Leaves any room and goes back to the character select, dropping the saved session and every timer.
  resetSelection() {
    this.closeHub();
    this.duelLog = null;
    this.hubInfo = null;
    clearTimeout(this.timer);
    clearInterval(this.countdown);
    this.closePacks?.();
    this.closePacks = null;
    this.game?.destroy();
    this.game = null;
    this.gameKey = null;
    this.room = null;
    this.duelist = null;
    this.draft = null;
    this.status = "";
    this.session.connected = false;
    this.session.code = "";
    localStorage.removeItem(this.storageKey);
    document.getElementById("collector-reconnect-timer")?.remove();
    document.getElementById("collector-turn-timer")?.remove();
    this.drawTurnTimer();
    this.mode = "characters";
    this.view = { phase: "characters" };
    this.onView(this.view);
    this.render();
  }
  // True when both (all four) players are connected: all seated and each seen by the Worker within the last 15 seconds.
  // Once a rotating match has started nobody waits for the others: the Worker plays for a player who stays away.
  paired(room = this.room, now = Date.now() + (this.serverOffset || 0)) {
    if (room?.rotating && room.game > 0) return this.session.connected;
    if (!this.session.connected || room?.players.length !== roomSize(room))
      return false;
    // Three players between duels go on without a missing one; the Worker decides when the duel starts.
    if (room.onslaught && room.game > 0) return true;
    return room.seen?.every((seenAt) => now - seenAt < SEEN_WITHIN_MS);
  }
  // 2v2 rooms (room.size 4): your team, your partner and the other team. A 1v1 room's team is the seat.
  myTeam(room = this.room) {
    return teamOf(room, this.seat);
  }
  partnerSeat(room = this.room) {
    return isTeamRoom(room)
      ? teamSeats(room, this.myTeam(room)).find((seat) => seat !== this.seat)
      : null;
  }
  // The host's partner choice in a 2v2 lobby: one button per other seat, the current partner pressed.
  // 2v2 lobby (user, 2026-11-26): four slots, the first two always Team A and the last two Team B. Until the draft starts
  // the host drags a player from one slot to another (or taps one slot, then another); whoever is there, or the open
  // seat, takes the first slot. Everyone else sees the same slots.
  // Only the host (seat 0) of a 2v2 room can rearrange the slots, and only before the draft starts.
  canArrange(room = this.room) {
    return isTeamRoom(room) && room.phase === "waiting" && this.seat === 0;
  }
  // The four 2v2 slots: Team A is slots 0-1, Team B slots 2-3. room.slots[slot] is the seat sitting in that slot (null for
  // an open seat).
  teamSlots(room, drafting) {
    const slots = room.slots || [0, 1, 2, 3],
      host = this.canArrange(room),
      pick = host ? this.slotPick : null;
    // One slot's portrait: for the host a button to tap or drag (rearranging seats), for guests a plain box.
    const card = (slot) => {
      const seat = slots[slot],
        player = seat == null ? null : room.players[seat],
        characterInfo = player
          ? this.content.characters[player.character]
          : null;
      const inner = `${characterInfo ? `<img src="assets/${esc(characterInfo.sprite)}" alt="${esc(characterInfo.name)}" draggable="false">` : ""}<strong>${player ? esc(player.name) : "Open seat"}</strong>${player ? this.seatState(room, seat, drafting) : "<small></small>"}${seat == null ? "" : this.starterSet(room, seat, host)}`;
      const classes = `tag-player-portrait draft-slot ${player ? "" : "tag-empty"} ${seat === this.seat ? "mine" : ""} ${pick === slot ? "picked" : ""}`;
      return host
        ? `<button class="${classes}" data-collector="slot" data-slot="${slot}" ${player ? 'data-draggable="1"' : ""} aria-pressed="${pick === slot}">${inner}</button>`
        : `<div class="${classes}" data-slot="${slot}">${inner}</div>`;
    };
    const team = (label, slotIndexes) =>
      `<div class="draft-team-column"><h3>${label}</h3><div class="tag-room-players">${slotIndexes.map(card).join("")}</div></div>`;
    return `<div class="draft-team-slots">${team("Team A", [0, 1])}${team("Team B", [2, 3])}</div>${room.phase !== "waiting" ? "" : `<p class="draft-team-hint">${host ? "Drag a player to another slot to change teams." : "The host arranges the teams."}</p>`}`;
  }
  // Dragging a slot card: a copy follows the pointer and the slot under it lights up. Dropping on another slot moves
  // the player there; a press without movement is a tap (action 'slot'). One listener set on the root, like installHold.
  // Called once per page root; the listener finds the current DraftUI through root.draftOwner so a new DraftUI reuses it.
  installSlotDrag() {
    const root = this.root;
    if (!root) return;
    root.draftOwner = this;
    if (root.draftSlotDrag) return;
    root.draftSlotDrag = true;
    let drag = null;
    const owner = () => root.draftOwner;
    // The team slot under the pointer.
    const target = (x, y) =>
      document
        .elementFromPoint(x, y)
        ?.closest?.(".draft-team-slots [data-slot]");
    // Ends a drag: removes the ghost and the highlight classes.
    const clear = () => {
      drag?.ghost?.remove();
      root
        .querySelectorAll(".draft-slot.drop-target,.draft-slot.dragging")
        .forEach((el) => el.classList.remove("drop-target", "dragging"));
      drag = null;
    };
    root.addEventListener("pointerdown", (e) => {
      const el = e.target.closest?.("[data-draggable][data-slot]");
      if (!el || e.button !== 0 || !owner()?.alive || !owner().canArrange())
        return;
      drag = {
        el,
        from: +el.dataset.slot,
        x: e.clientX,
        y: e.clientY,
        ghost: null,
      };
    });
    root.addEventListener(
      "pointermove",
      (e) => {
        if (!drag) return;
        if (!drag.ghost) {
          if (
            Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX
          )
            return;
          const box = drag.el.getBoundingClientRect();
          drag.ghost = drag.el.cloneNode(true);
          Object.assign(drag.ghost.style, {
            position: "fixed",
            left: box.left + "px",
            top: box.top + "px",
            width: box.width + "px",
            height: box.height + "px",
            pointerEvents: "none",
            opacity: ".85",
            zIndex: 1000,
            margin: 0,
          });
          drag.ghost.classList.add("draft-slot-ghost");
          drag.dx = e.clientX - box.left;
          drag.dy = e.clientY - box.top;
          document.body.append(drag.ghost);
          drag.el.classList.add("dragging");
        }
        drag.ghost.style.left = e.clientX - drag.dx + "px";
        drag.ghost.style.top = e.clientY - drag.dy + "px";
        const over = target(e.clientX, e.clientY);
        root
          .querySelectorAll(".draft-slot.drop-target")
          .forEach((el) => el !== over && el.classList.remove("drop-target"));
        if (over && over !== drag.el) over.classList.add("drop-target");
      },
      { passive: true },
    );
    root.addEventListener("pointerup", (e) => {
      if (!drag) return;
      const dragged = !!drag.ghost,
        from = drag.from,
        over = dragged ? target(e.clientX, e.clientY) : null;
      clear();
      if (!dragged) return;
      const ui = owner();
      ui.droppedAt = Date.now();
      ui.slotPick = null;
      const to = over ? +over.dataset.slot : -1;
      if (to >= 0 && to !== from)
        ui.enqueue(() =>
          ui.action("move-slot", {
            dataset: { from: String(from), to: String(to) },
          }),
        );
      else ui.render();
    });
    root.addEventListener("pointercancel", clear);
    // The portrait is an <img>: the browser's own image drag would cancel the pointer events after the first move.
    root.addEventListener("dragstart", (e) => {
      if (e.target.closest?.(".draft-team-slots")) e.preventDefault();
    });
  }
  // How a seat reads from here: you, your partner, or an opponent (by name in 2v2).
  // Who `seat` is.
  who(seat, room = this.room) {
    if (seat === this.seat) return "You";
    if (!isTeamRoom(room))
      return roomSize(room) > 2 ? seatName(room, seat) : "Your opponent";
    return (
      (teamOf(room, seat) === this.myTeam(room)
        ? "Your partner"
        : room.players[seat]?.name) || "An opponent"
    );
  }
  rejoinLink() {
    return draftRejoinLink(location.href, this.room?.code, this.duelist);
  }

  leaveDialog(title, body) {
    // Repeated Leave clicks should leave the first confirmation and its focus intact.
    if (document.querySelector("dialog[open] .draft-leave-confirmation"))
      return;
    const copy =
      this.room?.onslaught && this.rejoinLink()
        ? button("Copy my rejoin link", "copy-draft-rejoin") +
          '<small>Keep this link private. It opens your seat in Draft Duels.</small><p data-draft-copy-status role="status"></p>'
        : "";
    this.dialog(
      title,
      `<div class="draft-leave-confirmation">${body}${copy}</div>`,
    );
  }

  async restoreLinkedSeat() {
    const link = readDraftRejoinLink(location.href);
    if (!link) return null;
    history.replaceState(history.state, "", link.cleanUrl);
    if (!link.seat) return null;
    const previous = this.duelist;
    this.duelist = link.seat;
    try {
      const result = await this.api("poll");
      if (
        result.room?.code !== link.room ||
        !result.room.onslaught ||
        ["complete", "cancelled"].includes(result.room.phase) ||
        result.room.cancelled ||
        !result.record ||
        result.record.id !== link.seat.id
      )
        return null;
      const room =
        result.room.phase === "saved" ? await this.api("resume") : result;
      if (room.room?.code !== link.room || !room.record) return null;
      if (room.room.phase === "saved") this.resuming = link.room;
      return { ...room, record: { ...room.record, ...link.seat } };
    } catch {
      return null;
    } finally {
      this.duelist = previous;
    }
  }

  // Starts or resumes: reads the saved duelist, asks the Worker (poll) whether the room still exists and rebuilds the screen.
  // A 400 answer means the room is gone; other errors show the Retry screen (a 426 means the client is too old).
  async initialize() {
    const config = await fetch("./multiplayer-config.json").then((response) =>
      response.json(),
    );
    this.endpoint = config.signalingUrl.replace(/\/$/, "");
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(this.storageKey));
    } catch {
      saved = null;
    }
    const linked = await this.restoreLinkedSeat();
    this.duelist = linked?.record || (validDraftSeat(saved) ? saved : null);
    if (!this.duelist) {
      this.resetSelection();
      return;
    }
    this.restoring = true;
    try {
      const result = linked || (await this.api("poll"));
      if (
        !result.room ||
        result.room.phase === "complete" ||
        result.room.cancelled
      ) {
        this.resetSelection();
        return;
      }
      await this.accept(result);
      this.schedule();
    } catch (error) {
      if (error.status === 400) {
        this.resetSelection();
        return;
      }
      this.mode = "reconnect";
      this.status =
        error.status === 426
          ? error.message
          : "Unable to check your saved room. Retry when connected.";
      this.render();
    } finally {
      this.restoring = false;
    }
  }
  // POST to <rooms Worker>/v2/draft/<op> with the duelist's id and token, the game version, net 3 and the draft protocol. BigInt values are
  // sent as { __bigint }. Returns the JSON answer; errors carry .status.
  async api(op, body = {}) {
    const response = await fetch(`${this.endpoint}/v2/draft/${op}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(
        {
          id: this.duelist.id,
          token: this.duelist.token,
          version: roomVersion(replayVersion),
          net: 3,
          draft: DRAFT_PROTOCOL,
          ...(this.sleeve ? { sleeve: this.sleeve() } : {}),
          ...(this.shiny ? { shiny: this.shiny() } : {}),
          ...body,
        },
        (_, v) => (typeof v === "bigint" ? { __bigint: String(v) } : v),
      ),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const result = await response.json();
    if (!response.ok) {
      const error = Error(result.error || "Draft service unavailable.");
      error.status = response.status;
      throw error;
    }
    return result;
  }
  // A new duelist joins the Worker, which deals the first boosters.
  async register() {
    await shareMods(this);
    await this.sync(await this.api("register", { duelist: this.duelist }));
  }
  // Merges the Worker's copy of this player's record (pool, packs, ...) into this.duelist and saves it.
  async sync(result) {
    this.duelist = { ...this.duelist, ...result.record };
    await this.addRandomCards(result);
    this.data = { duelists: [this.duelist] };
    this.save();
  }
  // Random Pack boosters (2026-11-16): the Worker sends seeds only. Both players' cards are built here from the room's
  // seeds (random_cards.draft_cards), the same way on both devices, then join this player's pool and packs.
  async addRandomCards(result) {
    const room = result.room,
      seat = result.seat,
      players = room?.players || [];
    if (
      !room ||
      seat == null ||
      seat < 0 ||
      !players.some((player) => player.random?.length)
    )
      return;
    const seeds = players.map((player) => player.random || []),
      key = JSON.stringify(seeds);
    if (this.randomKey !== key) {
      const built = await this.python("draft-random-cards", { players: seeds });
      this.randomCards?.add?.(built.cards);
      this.randomBuilt = built.boosters;
      this.randomKey = key;
      this.cardIndex = null;
      this.randomCards?.draw?.(built.cards.map((entry) => entry.card.id));
    }
    const mine = this.randomBuilt?.[seat] || [];
    if (!mine.length) return;
    // Newest cards stay last in the pool (deck sort "Newest"): random boosters from the latest pick go after the
    // newest real boosters only when that pick was a Random Pack.
    const ids = this.duelist.packIds || [],
      packs = (this.duelist.packs || []).map((pack) => [...pack]),
      fresh = ids.filter((id) => id === RANDOM_PACK.id).length;
    let randomIndex = mine.length - fresh;
    ids.forEach((id, i) => {
      if (id === RANDOM_PACK.id) packs[i] = mine[randomIndex++] || [];
    });
    const allRandom = mine.flat(),
      pool = result.record.pool || [];
    if (fresh) {
      this.duelist.pool = [...pool, ...allRandom];
    } else {
      const newest = packs.flat().length;
      this.duelist.pool = [
        ...pool.slice(0, pool.length - newest),
        ...allRandom,
        ...pool.slice(pool.length - newest),
      ];
    }
    this.duelist.packs = packs;
  }
  // Each draft round has its own boosters, so "already opened" is remembered per round.
  // Key for "boosters of this round already opened".
  packsKey(room = this.room) {
    return room.loop ? `${room.code}:${room.round || 0}` : room.code;
  }
  // Relic scripts for the duel (draft_relics.duel_setup), built the same way on both clients from the room. clock: Ominous
  // Clock's turns from the room's earlier duels (collector-rules.js draftClockTurns, Discord Dec 10).
  // A 2v2 team plays both partners' relics together (every copy), with both decks as its cards.
  async duelSetup(room) {
    if (!room.loop || !room.relics?.some((relics) => relics.length)) return {};
    if (isTeamRoom(room)) {
      const order = duelOrder(room);
      return await this.python("draft-duel-setup", {
        relics: order.map((seats) => teamRelics(room, teamOf(room, seats[0]))),
        characters: order.map((seats) => room.players[seats[0]].character),
        decks: order.map((seats) => ({
          main: seats.flatMap((i) => room.decks[i].main || []),
          extra: seats.flatMap((i) => room.decks[i].extra || []),
        })),
        clock: order.map((seats) => draftClockTurns(room, seats)),
        seed: room.seed,
      });
    }
    const order = duelMap(room).order.flat();
    return await this.python("draft-duel-setup", {
      relics: order.map((i) => room.relics[i]),
      characters: order.map((i) => room.players[i].character),
      decks: order.map((i) => room.decks[i]),
      clock: order.map((i) => draftClockTurns(room, [i])),
      seed: room.seed,
    });
  }
  // This side's relics for the duel screen (a 2v2 team shares both partners').
  duelRelics(room) {
    return room.loop
      ? isTeamRoom(room)
        ? teamRelics(room, this.myTeam(room))
        : [...(room.relics?.[this.nearSeat(room)] || [])]
      : [];
  }
  // The opponent's drafted relics show in the duel like curses (user, 2026-11-14).
  opponentRelics(room) {
    return room.loop
      ? isTeamRoom(room)
        ? teamRelics(room, 1 - this.myTeam(room))
        : [...(room.relics?.[this.duelOpponent(room)] || [])]
      : [];
  }
  // True for a watching player of a Rotating 1v1 room while two others duel. mobile.js reads it to leave out what
  // only a duelist can do.
  get spectating() {
    return this.watches(this.room);
  }
  watches(room) {
    return (
      !!room?.rotating &&
      room.phase === "duel" &&
      duelMap(room).slot(this.seat) < 0
    );
  }
  // True while the deck editor may lie over the duel: in Draft Onslaught it closes by itself (onslaught-client.js).
  sitsOut(room) {
    return room?.phase === "duel" && (!!room.onslaught || this.watches(room));
  }
  // mobile.js: a watching player of a room may still send emotes (a spectator of the room list may not).
  get watcherEmotes() {
    return this.spectating;
  }
  showEmote(seat, emoji) {
    if (this.room.rotating && duelMap(this.room).slot(seat) < 0)
      showWatcherEmote(this, seat, emoji);
    else super.showEmote(seat, emoji);
  }
  // The seat at the bottom of the duel screen: yours, or while you watch the one that goes first.
  nearSeat(room) {
    return this.watches(room) ? duelMap(room).seat(0) : this.seat;
  }
  onNearSide(seat) {
    return this.room.rotating
      ? seat === this.nearSeat(this.room)
      : super.onNearSide(seat);
  }
  // Also counts the set for the Elo rating; its result screen is drawn again once the new rating is saved.
  hydrate(result) {
    super.hydrate(result);
    noteDraftSet(result, () => {
      if (this.alive && ["decided", "result"].includes(this.mode))
        this.render();
    });
  }
  // Handles every Worker answer { room, seat, record, now }: stores the room, links the hub, and shows the screen that fits room.phase.
  // result.now is the Worker clock, used (serverOffset) to judge who is connected.
  async accept(result) {
    if (!this.sitsOut(result.room)) closeOutEditor(this);
    // A three-player match names its winners, not one winner: the screens here read room.winner.
    const winners = result.room?.onslaught?.match.winners;
    if (winners?.length)
      result.room.winner = winners.includes(result.seat)
        ? result.seat
        : winners[0];
    if (!this.alive || (await acceptSave(this, result))) return;
    if (
      !result.record?.room ||
      !result.room ||
      result.room.cancelled ||
      (result.room.phase === "complete" &&
        result.room.players.length !== roomSize(result.room))
    ) {
      // A room closed because a player did not come back in time (collector.mjs closeRoom) says so to the others.
      const code = this.room?.code,
        closed = result.record?.closed;
      this.resetSelection();
      if (code && closed?.code === code)
        this.dialog(
          "Draft Duels",
          `<p>${esc(closed.name)} ${closed.left ? "left the match, so it ended with no winner." : "did not come back in time, so the room closed."}</p>`,
        );
      return;
    }
    // A seat freed before the draft moves the seats after it down one: the match hub is joined again with the new seat.
    if (
      this.room &&
      this.room.code === result.room.code &&
      this.seat != null &&
      result.seat !== this.seat
    )
      this.closeHub();
    // Pending input 2026-12-27, item 53: the players waiting in a room hear a chime when someone joins its code.
    if (
      this.room?.code === result.room.code &&
      result.room.players.length > (this.room.players?.length || 0)
    )
      playUISound(PLAYER_JOINED_SOUND);
    this.announceDuel(result);
    this.hydrate(result);
    this.serverOffset = result.now - Date.now();
    this.session.connected = true;
    this.status = "";
    const phase = result.room.phase;
    if (phase === "siding" && !this.paired(result.room, result.now)) {
      await this.sync(result);
      this.room = result.room;
      this.seat = result.seat;
      this.connectHub();
      this.closePacks?.();
      this.closePacks = null;
      this.shown = -1;
      this.mode = "paused";
      this.view = { phase: "paused" };
      this.onView(this.view);
      this.updateReconnectTimer();
      this.render();
      return;
    }
    if (["picking", "shopping", "midpoint", "decided"].includes(phase)) {
      await this.sync(result);
      const round = result.room.round;
      this.room = result.room;
      this.seat = result.seat;
      // Boosters bought in the shop are opened there.
      if (phase !== "shopping") {
        this.closePacks?.();
        this.closePacks = null;
      }
      this.game?.destroy();
      this.game = null;
      this.connectHub();
      this.session.code = this.room.code;
      this.updateReconnectTimer();
      if (phase === "picking" && this.pickRound !== round) {
        this.pickRound = round;
        this.choice = {};
      }
      if (phase === "picking" && this.room.onslaught)
        this.choice = keepFreeChoices(this.room, this.choice, this.seat);
      if (phase === "shopping" && this.mode === "editor") return;
      this.mode = phase;
      this.view = { phase };
      this.onView(this.view);
      this.render();
      return;
    }
    if (
      phase === "drafting" &&
      this.mode === "editor" &&
      this.room?.phase !== "shopping"
    ) {
      await this.sync(result);
      this.room = result.room;
      this.seat = result.seat;
      this.connectHub();
      return;
    }
    if (phase === "drafting") {
      await this.sync(result);
      this.room = result.room;
      this.seat = result.seat;
      this.game?.destroy();
      this.game = null;
      this.connectHub();
      this.serverOffset = result.now - Date.now();
      this.session.connected = true;
      this.session.code = this.room.code;
      this.updateReconnectTimer();
      this.mode = "waiting";
      this.view = { phase: "drafting" };
      this.onView(this.view);
      this.render();
      await this.showFusions();
      if (!this.room.ready?.[this.seat] && !this.closePacks) {
        if (
          this.duelist.packsFinishedRoom === this.packsKey() ||
          !this.duelist.packs?.length
        ) {
          await this.action("edit");
          this.showListNews();
        } else await this.action("packs");
      }
      return;
    }
    if (phase === "complete") {
      await this.sync(result);
      this.room = result.room;
      this.seat = result.seat;
      this.closeHub();
      this.game?.destroy();
      this.game = null;
      this.mode = "result";
      this.view = { phase: "complete" };
      this.onView(this.view);
      this.onResult?.(this.room.winner === this.myTeam());
      this.render();
      return;
    }
    await super.accept(result);
  }
  hydrate(result) {
    super.hydrate(result);
    markViewer(this, result.room, result.seat);
  }
  hubClock(message) {
    super.hubClock(message);
    trackSaveState(this, message);
  }
  hubMessage(text) {
    super.hubMessage(text);
    if (this.room?.onslaught) followOnslaughtDuel(this);
  }
  // Rotating 1v1: a new duel of the cycle starts, often straight after the last one. The duel screen is built anew.
  announceDuel({ room, seat }) {
    const duel = `${room.code}:${room.game}`;
    if (!room.rotating || room.phase !== "duel" || this.announcedDuel === duel)
      return;
    this.announcedDuel = duel;
    if (this.mode === "duel") this.onView({ phase: "next-duel" });
    if (!this.restoring)
      this.nextDuelNote = {
        text: duelNotice(room, duelMap(room).order.flat()),
      };
  }
  // A three-player room's duel runs on its own engine and reports differently (onslaught/onslaught-client.js).
  async updateDuel(room) {
    if (room?.onslaught) return updateOnslaughtDuel(this, room);
    return super.updateDuel(room);
  }
  async request(action, value) {
    if (!this.room?.onslaught || this.room.phase !== "duel")
      return super.request(action, value);
    if (action === "surrender") surrenderOnslaughtDuel(this, this.room.game);
    else if (action === "duel-response") answerOnslaughtDuel(this, value, wire);
    else return super.request(action, value);
  }
  // Draft Onslaught rolls for the seats again before every duel (onslaught-room.mjs seatDuel), so its dice always show.
  opensWithCeremony(room) {
    return !!room.onslaught || super.opensWithCeremony(room);
  }
  async openingCeremony(room) {
    if (room.onslaught) return rollForSeats(this, room);
    // The rotation sets who goes first (announceDuel says so).
    if (room.rotating) return;
    return super.openingCeremony(room);
  }
  duelOpponent(room) {
    if (room.rotating && room.phase === "duel") {
      const map = duelMap(room);
      return map.seat(1 - map.slot(this.nearSeat(room)));
    }
    if (!room.onslaught) return super.duelOpponent(room);
    return room.onslaught.order.find((seat) => seat !== this.seat);
  }
  duelView(room, enemyRelics) {
    const view = super.duelView(room, enemyRelics);
    // The screen looks characters up by name, so it needs all three.
    if (room.onslaught)
      view.characters = room.players.map((player) => player.character);
    if (this.watches(room)) {
      view.run.character = room.players[this.nearSeat(room)].character;
      view.run.pool = [];
    }
    return view;
  }
  // Three players: nobody waits for a player who is out of the duel (knocked out, surrendered or forfeited), so the
  // screens count them as there.
  isOut(seat, room = this.room) {
    const game = this.game?.duel?.game;
    return (
      !!room?.onslaught?.order &&
      room.phase === "duel" &&
      !!game &&
      !game.alive[room.onslaught.order.indexOf(seat)]
    );
  }
  overlay(room) {
    super.overlay(room);
    if (room?.onslaught)
      room.seen = room.seen.map((at, seat) =>
        this.isOut(seat, room) ? Infinity : at,
      );
  }
  netStatus() {
    const status = super.netStatus();
    const online = this.hubInfo?.online;
    if (this.room?.onslaught && online)
      status.partnerOnline = online.every(
        (isOnline, seat) => isOnline || seat === this.seat || this.isOut(seat),
      );
    return status;
  }
  // Follows a duelist's name on the life bars (mobile.js), where two can have the same character or name.
  seatTag(index) {
    const room = this.room;
    return room?.onslaught || room?.rotating
      ? seatMark(room, this.portraitSeat(room, index))
      : "";
  }
  portraitSeat(room, index) {
    if (room?.rotating)
      return index === 0 ? this.nearSeat(room) : this.duelOpponent(room);
    if (!room?.onslaught) return super.portraitSeat(room, index);
    const { order } = room.onslaught,
      seat = order.indexOf(this.seat),
      duel = this.game?.duel;
    if (!duel) return this.seat;
    const side = this.game.boardSide(seat) ?? this.game.watchSide[seat];
    return order[duel.sides[index === 0 ? side : 1 - side]];
  }
  drawTurnTimer() {
    super.drawTurnTimer();
    if (this.room?.onslaught) drawOnslaughtHud(this);
    else if (this.room?.rotating)
      drawRotatingHud(this, [
        this.portraitSeat(this.room, 0),
        this.portraitSeat(this.room, 1),
      ]);
    else removeOnslaughtHud();
  }
  // Wraps a screen body in the page frame with the Back button and chat slot.
  page(body) {
    this.root.innerHTML = `<div class="collector-page draft-pvp"><header><h1>Draft Duels</h1>${chatSlot()}${button("Back", "back")}</header><div class="collector-content">${this.status ? `<p role="status">${esc(this.status)}</p>` : ""}${body}</div></div>`;
  }
  // Draft Screen tiles show art and a name only, like the shop: hover for a tooltip, hold or right-click for details.
  relicTip(key, seat) {
    const { name, text } = relicWords(this.content, this.room, key, seat);
    return this.content.artifacts[key] ? `${name}: ${text}` : key;
  }
  // Opens the relic card window.
  inspectRelic(key, seat) {
    if (!this.content.artifacts[key]) return;
    const { name, text, changed } = relicWords(
      this.content,
      this.room,
      key,
      seat,
    );
    if (!changed) return this.dialog("", relicCard(this.content, key));
    // A changed relic's card says what it does here, in red.
    const [, price] = this.content.artifacts[key];
    const artifacts = { ...this.content.artifacts, [key]: [name, price, text] };
    this.dialog(
      "",
      `<div class="onslaught-changed" title="${CHANGED_HINT}">${relicCard({ ...this.content, artifacts }, key, { whole: true })}</div>`,
    );
  }
  // Opens details of a relic or pack offer.
  inspectOffer(kind, value) {
    if (kind === "relic") this.inspectRelic(value);
    else if (kind === "card") this.inspect(Number(value));
    else if (this.inspectPack) this.inspectPack(value);
    else
      this.dialog(
        this.content.packs.find((pack) => pack.id === value)?.name || value,
        "",
      );
  }
  // One listener set on the root: a 500 ms press (or right-click) inspects; the tap that ends a hold does not select.
  installHold() {
    const root = this.root;
    if (!root) return;
    root.draftOwner = this;
    if (root.draftHold) return;
    root.draftHold = true;
    let hold = null;
    // The offer tile under the pointer, only while this room is picking.
    const owner = () => root.draftOwner,
      target = (e) =>
        owner()?.alive && ["picking", "shopping"].includes(owner().mode)
          ? e.target?.closest?.("[data-draft-inspect]")
          : null;
    // Drops a pending hold (its timer) before it inspects anything.
    const cancel = () => {
      if (hold) {
        clearTimeout(hold.timer);
        hold = null;
      }
    };
    root.addEventListener(
      "pointerdown",
      (e) => {
        cancel();
        const el = target(e);
        if (!el || e.button !== 0) return;
        const x = e.clientX,
          y = e.clientY;
        hold = {
          x,
          y,
          timer: setTimeout(() => {
            hold = null;
            const ui = owner();
            ui.heldAt = Date.now();
            ui.inspectOffer(el.dataset.kind, el.dataset.draftInspect);
          }, 500),
        };
      },
      true,
    );
    root.addEventListener(
      "pointermove",
      (e) => {
        if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 14)
          cancel();
      },
      { capture: true, passive: true },
    );
    for (const type of ["pointerup", "pointercancel", "scroll"])
      root.addEventListener(type, cancel, { capture: true, passive: true });
    root.addEventListener("contextmenu", (e) => {
      const el = target(e);
      if (!el) return;
      e.preventDefault();
      cancel();
      const ui = owner();
      ui.heldAt = Date.now();
      ui.inspectOffer(el.dataset.kind, el.dataset.draftInspect);
    });
  }
  // Small relic button; tapping inspects it.
  relicIcon(key, seat) {
    const relic = this.content.artifacts[key],
      info = this.content.artifactInfo[key];
    return relic
      ? `<button class="draft-owned-relic ${relicWords(this.content, this.room, key, seat).changed ? "onslaught-changed-relic" : ""}" data-collector="inspect-relic" data-relic="${esc(key)}" data-seat="${seat ?? ""}" title="${esc(this.relicTip(key, seat))}" aria-label="${esc(relic[0])}">${relicArtwork(relicImage(info?.art))}</button>`
      : "";
  }
  // Relic fusion (2026-12-19): the rooms Worker fuses a player's complete sets (room.fusions); that player sees the same
  // reveal as in solo runs, once per fusion (remembered across reloads).
  async showFusions() {
    const r = this.room;
    let seen;
    try {
      seen = new Set(
        JSON.parse(localStorage.getItem("ygo-draft-fusions-seen") || "[]"),
      );
    } catch {
      seen = new Set();
    }
    const fresh = (r?.fusions || [])
      .map((f, i) => ({ ...f, id: [r.code, i, f.relic].join(":") }))
      .filter(
        (f) =>
          f.seat === this.seat &&
          !seen.has(f.id) &&
          this.content.artifacts[f.relic],
      );
    if (!fresh.length) return;
    for (const f of fresh) seen.add(f.id);
    try {
      localStorage.setItem(
        "ygo-draft-fusions-seen",
        JSON.stringify([...seen].slice(-40)),
      );
    } catch {}
    const relic = (k) => ({
      name: this.content.artifacts[k][0],
      img: relicImage(this.content.artifactInfo[k]?.art),
      text: this.content.artifacts[k][2],
    });
    for (const f of fresh)
      await playRelicFusion({
        pieces: f.pieces.filter((p) => this.content.artifacts[p]).map(relic),
        result: relic(f.relic),
        sound: playUISound,
      });
  }
  // The relics a seat drafted so far.
  relicIcons(seat) {
    return (this.room.relics?.[seat] || [])
      .map((key) => this.relicIcon(key, seat))
      .join("");
  }
  // Starter relics rooms (2026-12-01): the relic a loadout brings (draft-starters.js), shown before the draft starts; then
  // the Worker's room.starters (Ryou Bakura's random one is drawn there). A random starter shows as "?".
  // The starter relic key for a character and loadout, or null.
  starterKey(character, variant = 0) {
    const characterInfo = this.content.characters[character];
    return characterInfo
      ? draftStarter(
          character,
          variant === 1 ? 1 : 0,
          loadoutStarter(characterInfo, variant === 1 ? 1 : 0),
        )
      : null;
  }
  // The starter relic of a seat: the Worker's room.starters once set, else the character's own.
  seatStarter(room, seat) {
    const player = room.players[seat];
    return (
      room.starters?.[seat] ??
      (player ? this.starterKey(player.character, player.variant) : null)
    );
  }
  // still: inside a host's 2v2 slot button, where a nested button would break the slot, so a plain picture with its tooltip.
  starterIcon(key, still = false) {
    if (!key) return "";
    if (still) {
      const relic = this.content.artifacts[key],
        tip = relic ? this.relicTip(key) : "Random starter relic";
      return `<span class="draft-owned-relic ${relic ? "" : "draft-starter-random"}" title="${esc(tip)}">${relic ? relicArtwork(relicImage(this.content.artifactInfo[key]?.art)) : "<b>?</b>"}</span>`;
    }
    return key === STARTER_RANDOM
      ? '<button class="draft-owned-relic draft-starter-random" data-collector="starter-random" title="Random starter relic" aria-label="Random starter relic"><b>?</b></button>'
      : this.relicIcon(key);
  }
  // The seat's starter relic shown in the lobby, when the room has Starter relics.
  starterSet(room, seat, still = false) {
    return room.starterRelics && room.players[seat]
      ? `<span class="draft-relic-set draft-starter-set">${this.starterIcon(this.seatStarter(room, seat), still)}</span>`
      : "";
  }
  // Score, goal and both players' relics in one compact strip.
  // Each player's name and relics sit in one framed block, yours gold and your opponent's red, so a long row of relics
  // never reads as the other player's (Nori, Discord 2026-11-21).
  // A 2v2 room shows each team as one block: both names, then each partner's relics.
  standing() {
    const room = this.room,
      me = this.seat,
      name = (seat) => esc(room.players[seat]?.name || ""),
      side = (seat, who) =>
        `<div class="draft-side ${who}"><b>${name(seat)}</b><span class="draft-relic-set">${this.relicIcons(seat)}</span></div>`;
    if (room.onslaught) return onslaughtStanding(room, me);
    if (room.rotating)
      return rotatingStanding(room, me, (seat) => this.relicIcons(seat));
    if (isTeamRoom(room)) {
      const mine = this.myTeam(room),
        team = (team, who) =>
          `<div class="draft-side ${who}">${teamSeats(room, team)
            .map(
              (seat) =>
                `<b>${name(seat)}</b><span class="draft-relic-set">${this.relicIcons(seat)}</span>`,
            )
            .join("")}</div>`;
      return `<div class="draft-standing draft-team-standing">${team(mine, "mine")}<span class="draft-score">${room.score[mine]} – ${room.score[1 - mine]}</span>${team(1 - mine, "theirs")}<span class="draft-goal">First to ${room.target} wins</span></div>`;
    }
    return `<div class="draft-standing">${side(me, "mine")}<span class="draft-score">${room.score[me]} – ${room.score[1 - me]}</span>${side(1 - me, "theirs")}<span class="draft-goal">First to ${room.target} wins</span></div>`;
  }
  // Your current deck, read-only, while you pick a relic and pack or wait for your opponent (Nori, Discord 2026-11-21).
  hasDeck() {
    const deck = this.duelist?.draftDeck || this.duelist?.deck;
    return !!(deck?.main?.length || deck?.extra?.length);
  }
  // Your cards while you pick (Nori, Discord 2026-12-20: "Can we Check our ENTIRE Collection ... While Choosing Packs or a
  // Relic?"; user: "Fair", then option A): the whole Draft pool, read-only, deck cards first with a pastel-blue rim. The
  // type tabs, In deck / Not in deck and the name or text search only hide tiles, so the window draws its cards once,
  // and it keeps its height while filtered so the tabs stay under the finger (as the pack window).
  viewDeck() {
    const du = this.duelist || {},
      deck = du.draftDeck || du.deck || { main: [], extra: [] },
      whole = !!du.pool?.length,
      pool = whole ? du.pool : [...(deck.main || []), ...(deck.extra || [])],
      inDeck = new Set(whole ? this.pickedFromDeck() : pool.map((_, i) => i)),
      cards = pool.map((id) => this.cardById(id));
    const fits = (c, t) =>
        t === "All" ||
        (t === "Extra"
          ? isExtraDeckCard(c)
          : !!(
              Number(c?.data?.type) &
              ({ Monster: 1, Spell: 2, Trap: 4 }[t] || 0)
            )),
      order = pool
        .map((_, i) => i)
        .sort(
          (a, b) =>
            inDeck.has(b) - inDeck.has(a) ||
            frameLevelName(cards[a], cards[b]) ||
            a - b,
        );
    const tabs = DECK_TYPE_TABS.map(
      (t) =>
        `<button type="button" data-pool-type="${t}" class="${t === "All" ? "active" : ""}" aria-pressed="${t === "All"}">${t}</button>`,
    ).join("");
    const status =
      '<select data-pool-status aria-label="Deck status"><option value="Any">Any card</option><option value="In">In deck</option><option value="Out">Not in deck</option></select>';
    this.dialog(
      "Your cards",
      `<div class="draft-pool-view"><div class="draft-tabs">${tabs}<input type="search" data-pool-search placeholder="Search cards" aria-label="Search cards">${status}</div><div class="cardgrid opponent-deck-grid">${order.map((i) => `<button class="cardbtn${inDeck.has(i) ? " in-deck" : ""}" data-inspect="${pool[i]}" data-i="${i}" aria-label="${esc(cards[i]?.name || "")}"><img src="${this.image(pool[i])}" alt="" loading="lazy"></button>`).join("")}</div></div>`,
    );
    const box =
      typeof document !== "undefined" &&
      document.querySelector("#modal .draft-pool-view");
    if (!box) return;
    let type = "All",
      text = "",
      status_ = "Any";
    const tiles = [...box.querySelectorAll("[data-i]")],
      texts = new Map();
    const apply = () => {
      if (!box.style.minHeight) box.style.minHeight = box.offsetHeight + "px";
      for (const el of tiles) {
        const i = +el.dataset.i,
          c = cards[i];
        let show =
          fits(c, type) &&
          (status_ === "Any" || inDeck.has(i) === (status_ === "In"));
        if (show && text) {
          if (!texts.has(i))
            texts.set(i, `${c?.name || ""}\n${c?.desc || ""}`.toLowerCase());
          show = texts.get(i).includes(text);
        }
        el.hidden = !show;
      }
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pool-type]");
      if (!b) return;
      type = b.dataset.poolType;
      for (const x of box.querySelectorAll("[data-pool-type]")) {
        const on = x === b;
        x.classList.toggle("active", on);
        x.setAttribute("aria-pressed", String(on));
      }
      apply();
    });
    box.querySelector("[data-pool-search]").addEventListener("input", (e) => {
      text = e.target.value.trim().toLowerCase();
      apply();
    });
    box.querySelector("[data-pool-status]").addEventListener("change", (e) => {
      status_ = e.target.value;
      apply();
    });
  }
  // The pick screen: relic offers and pack offers (up to one of each, only the pack in a No relics room). The Worker's room.pickOrder says who picks; room.picks[seat] holds each seat's choice.
  pickingMarkup() {
    if (this.room.onslaught) return rewardsMarkup(this);
    const room = this.room,
      me = this.seat,
      offer = room.offer,
      picks = room.picks,
      turn = room.pickOrder.find((seat) => !picks[seat]),
      mine = turn === me,
      choice = this.choice || {};
    // Who already picked offer i of `kind`, as its tile label ('Your pick', 'Partner’s pick' ...), or ''.
    const owner = (kind, i) => {
      const seat = picks.findIndex((pick) => pick?.[kind] === i);
      if (seat >= 0 && picks[seat].auto) return `${who(seat)} · Timer`;
      return who(seat);
    };
    // Whose pick a tile is (picks[s].auto: the pick timer chose it, collector.mjs pickTimeUp).
    const who = (seat) =>
      seat < 0
        ? ""
        : seat === me
          ? "Your pick"
          : isTeamRoom(room)
            ? teamOf(room, seat) === this.myTeam(room)
              ? "Partner’s pick"
              : `${room.players[seat]?.name || "Opponent"}’s pick`
            : roomSize(room) > 2
              ? `${seatName(room, seat)}’s pick`
              : "Opponent’s pick";
    // One offer tile (relic or pack) with its pick label; data-draft-inspect lets a hold inspect it.
    const tile = (kind, i, value, art, name, tip) => {
      const pickedBy = owner(kind, i),
        chosen = choice[kind] === i;
      return `<button data-collector="choose-${kind}" data-index="${i}" data-kind="${kind}" data-draft-inspect="${esc(value)}" class="draft-offer ${chosen ? "selected" : ""} ${pickedBy ? "taken" : ""}" title="${esc(tip)}" aria-pressed="${chosen}" ${!mine || pickedBy ? "disabled" : ""}>${art}<b>${esc(name)}</b>${pickedBy ? `<em class="draft-pick-owner">${pickedBy}</em>` : ""}</button>`;
    };
    const relic = (key, i) => {
      const relic = this.content.artifacts[key],
        info = this.content.artifactInfo[key];
      return tile(
        "relic",
        i,
        key,
        relicArtwork(relicImage(info?.art)),
        relic?.[0] || key,
        this.relicTip(key),
      );
    };
    const pack = (id, i) => {
      const packInfo =
        id === RANDOM_PACK.id
          ? RANDOM_PACK
          : this.content.packs.find((candidate) => candidate.id === id);
      return tile(
        "pack",
        i,
        id,
        `<img src="assets/packs/${esc(id)}.jpg${id === "DRAFT-DARTZ" ? "?v=dartz-cover-20261020" : ""}" alt="">`,
        packInfo?.name || id,
        packInfo?.name || id,
      );
    };
    const label = isTeamRoom(room)
        ? mine
          ? "Confirm"
          : turn === undefined
            ? "Everyone has picked"
            : `${this.who(turn)} is picking…`
        : picks[me]
          ? roomSize(room) > 2
            ? "Waiting for the others…"
            : "Waiting for your opponent…"
          : mine
            ? "Confirm"
            : roomSize(room) > 2
              ? `${this.who(turn)} is picking…`
              : "Opponent is picking…",
      // No relics in this room, or a Draft Screen past the room's relic rounds (advanced setting relicRounds).
      noRelics = !!room.noRelics || !offer.relics?.length;
    return `<section class="draft-pick-screen"><div class="draft-pick-head"><h2>Draft ${room.round}</h2>${this.standing()}<span class="draft-min"><span>${room.rotating ? rotatingGoal(roomSize(room)) : `First to ${room.target} wins`}</span> · <span>Deck ${Math.min(FULL_DECK_MIN, 20 + 10 * room.round)}+</span>${noRelics ? " · <span>No relics</span>" : ""}${room.turnLimit ? ` · <span>Turn limit ${room.turnLimit}</span>` : ""}</span>${room.games?.at(-1)?.reason === "Turn limit" ? `<p class="draft-no-relics-note">Duel ${room.games.at(-1).game} reached the turn limit and ended on LP.</p>` : ""}${this.hasDeck() ? button("View cards", "view-deck", 'class="draft-view-deck"') : ""}</div><div class="draft-offers">${noRelics ? "" : `<div class="draft-offer-group"><h3>Relics</h3><div class="draft-offer-row" style="--cols:${offerColumns(offer.relics.length)}">${offer.relics.map(relic).join("")}</div></div>`}<div class="draft-offer-group"><h3>Character packs</h3><div class="draft-offer-row" style="--cols:${offerColumns(offer.packs.length)}">${offer.packs.map(pack).join("")}</div></div></div>${button(label, "confirm-pick", `class="draft-confirm start-run" ${!mine || (!noRelics && choice.relic === undefined) || choice.pack === undefined || !this.paired() ? "disabled" : ""}`)}</section>`;
  }
  // The match is decided: shows who won and the continue vote (room.continueVotes).
  decidedMarkup() {
    const room = this.room,
      won = room.winner === this.myTeam(room),
      votes = room.continueVotes || [],
      voted = votes[this.seat] === true;
    if (room.onslaught)
      return onslaughtDecidedMarkup(
        room,
        this.seat,
        this.standing(),
        button,
        this.paired(),
      );
    if (room.rotating)
      return rotatingDecidedMarkup(
        room,
        this.seat,
        this.standing(),
        button,
        this.paired(),
      );
    if (isTeamRoom(room)) {
      const waiting = room.players
        .map((_, i) => i)
        .filter((i) => i !== this.seat && votes[i] !== true).length;
      return `<section class="collector-result draft-decided ${won ? "triumph" : ""}"><h2>${won ? "Match won!" : "Match lost"}</h2>${this.standing()}<p>${won ? "Your team" : "The other team"} reached ${room.target} wins first.</p><p>Keep playing? If all four agree, the goal becomes ${room.target + GOAL_STEP} wins and the drafts go on.</p><p role="status">${voted ? (waiting ? `You want to continue. Waiting for ${waiting} more…` : "") : votes.some((vote) => vote === true) ? "Someone wants to continue!" : ""}</p>${button(voted ? "Waiting…" : `Continue to ${room.target + GOAL_STEP} wins`, "continue-match", `class="start-run" ${voted || !this.paired() ? "disabled" : ""}`)}${button("End match", "end-match")}</section>`;
    }
    return `<section class="collector-result draft-decided ${won ? "triumph" : ""}"><h2>${won ? "Match won!" : "Match lost"}</h2>${this.standing()}${ratingChange(this)}<p>${won ? "You" : "Your opponent"} reached ${room.target} wins first.</p><p>Keep playing? If you both agree, the goal becomes ${room.target + GOAL_STEP} wins and the drafts go on.</p>${room.quick ? "<p>Further duels don’t change your rating.</p>" : ""}<p role="status">${voted ? "You want to continue. Waiting for your opponent…" : votes[1 - this.seat] ? "Your opponent wants to continue!" : ""}</p>${button(voted ? "Waiting…" : `Continue to ${room.target + GOAL_STEP} wins`, "continue-match", `class="start-run" ${voted || !this.paired() ? "disabled" : ""}`)}${button("End match", "end-match")}</section>`;
  }
  // Draws the screen for this.mode. Modes not handled here (characters aside) fall through to CollectorUI.render().
  render() {
    syncOnlineChat(this);
    if (!this.alive || this.mode === "duel") return;
    document
      .querySelectorAll(".duel-portrait-timer")
      .forEach((el) => el.remove());
    if (this.mode !== "shopping") leaveShopkeeper();
    clearDuelEmotes();
    if (renderSaveScreen(this)) return;
    if (this.mode === "characters") {
      this.selectedCharacter ??= this.content.playable[0];
      const markup = draftCharacterSelect(
        this.content,
        this.selectedCharacter,
        this.image,
        this.profile,
        {
          variant: this.variantFor(this.selectedCharacter),
          unlocked: alternateUnlocked(this.profile, this.selectedCharacter),
          starter: this.starterKey(
            this.selectedCharacter,
            this.variantFor(this.selectedCharacter),
          ),
        },
      );
      keepScroll(this.root, () => {
        this.root.innerHTML = markup;
      });
      addSavedButton(this);
      return;
    }
    if (this.mode === "picking") {
      keepScroll(this.root, () => this.page(this.pickingMarkup()));
      if (this.room.onslaught) wireRewards(this);
      this.drawDeckClock();
      return;
    }
    if (this.mode === "midpoint") {
      keepScroll(this.root, () => this.page(midpointMarkup(this)));
      this.drawDeckClock();
      return;
    }
    if (this.mode === "shopping") {
      keepScroll(this.root, () => {
        this.root.innerHTML = shopMarkup(this);
      });
      wireShop(this);
      this.drawDeckClock();
      return;
    }
    if (this.mode === "editor" && this.duelist) {
      this.renderEditor();
      return;
    }
    // Reaching the goal wins the match and unlocks the Gaia The Fierce Knight sleeve (sleeves.js); marking twice changes nothing.
    if (
      (this.mode === "decided" || this.mode === "result") &&
      this.room.winner === this.myTeam()
    )
      document.dispatchEvent(
        new CustomEvent("sleeve-mark", { detail: "draft" }),
      );
    if (this.mode === "decided") {
      this.page(this.decidedMarkup());
      return;
    }
    if (this.mode === "waiting") {
      const room = this.room,
        ready = !!room.ready?.[this.seat],
        drafting = room.phase === "drafting",
        size = roomSize(room);
      // A 2v2 room shows its four slots instead (teamSlots).
      const seats = this.seat === 1 ? [1, 0] : [0, 1];
      this.page(
        `<section class="tag-room collector-room${isTeamRoom(room) ? " draft-team-room" : ""}"><div class="tag-room-heading"><div><small>ROOM CODE</small>${roomCodeControl(room.code, !!room.phase && room.phase !== "waiting")}</div><h2>${room.players.length} / ${size} players</h2></div>${room.loop && room.game > 0 ? this.standing() : ""}${
          room.onslaught
            ? onslaughtSeats(room, this.content, (i) =>
                this.seatState(room, i, drafting),
              )
            : room.rotating
              ? rotatingSeats(
                  room,
                  this.content,
                  (i) =>
                    this.seatState(room, i, drafting) +
                    this.starterSet(room, i),
                )
              : size === 4
                ? this.teamSlots(room, drafting)
                : `<div class="tag-room-players">${seats
                    .map((i) => {
                      const player = room.players[i],
                        characterInfo = player
                          ? this.content.characters[player.character]
                          : null;
                      return `<div class="tag-player-portrait ${player ? "" : "tag-empty"}">${characterInfo ? `<img src="assets/${esc(characterInfo.sprite)}" alt="${esc(characterInfo.name)}">` : ""}<strong>${player ? esc(player.name) : "Waiting for opponent"}</strong>${player ? this.seatState(room, i, drafting) + (room.quick ? ratingBadge(player.elo) : "") : "<small></small>"}${this.starterSet(room, i)}</div>`;
                    })
                    .join("")}</div>`
        }${room.rotating ? `<p class="draft-no-relics-note"><strong>Rotating 1v1</strong> · ${rotatingRules(size)}</p>` : ""}${room.onslaught ? `<p class="draft-no-relics-note">${onslaughtRulesLine(room.onslaught, room.noRelics)}</p>${incompatibleButton()}` : room.noRelics ? '<p class="draft-no-relics-note"><strong>No relics</strong> · Every duel in this room is played without relics.</p>' : ""}${room.starterRelics ? '<p class="draft-no-relics-note"><strong>Starter relics</strong> · Each player also plays their duelist’s starter relic.</p>' : this.starterMissing === room.code ? '<p class="draft-no-relics-note">Starter relics are not available yet. This room plays without them.</p>' : ""}${hasTournamentRules(room) ? `<p class="draft-no-relics-note"><strong>Tournament rules</strong> · ${esc(this.rulesLine(room))}</p>` : this.rulesMissing === room.code ? '<p class="draft-no-relics-note">Tournament rules are not available yet. This room plays without them.</p>' : ""}${hasAdvancedRules(room) && !room.onslaught ? `<p class="draft-no-relics-note"><strong>Advanced settings</strong> · ${esc(this.advancedLine(room))}</p>` : this.advancedMissing === room.code ? '<p class="draft-no-relics-note">Advanced settings are not available yet. This room plays without them.</p>' : ""}${room.onslaught ? onslaughtAwayMarkup(room) + hexMarkup(this) : ""}<p>${drafting ? `Open your boosters and build your deck (at least ${this.minDeck()} cards).` : size === 4 ? "All four players must be ready to open boosters." : size === 3 ? "All three players must be ready to open boosters." : "Both players must be ready to open boosters."}</p><div class="draft-room-actions">${drafting ? button("Open boosters", "packs", ready ? "disabled" : "") + button("Edit deck", "edit", ready ? "disabled" : "") : ""}${(ready || !drafting) && this.hasDeck() ? button("View cards", "view-deck") : ""}${button(ready ? "Ready — waiting…" : drafting ? "Ready for Duel" : "Ready", drafting ? "ready-draft" : "open-ready", ready || !this.paired() ? "disabled" : "")}${button(room.loop && room.game > 0 ? "Leave match" : this.seat === 0 ? "Cancel room" : "Leave room", "leave")}</div></section>`,
      );
      return;
    }
    if (this.mode === "result") {
      const room = this.room,
        loop = room.loop,
        won = room.winner === this.myTeam(room);
      if (room.rotating) {
        this.page(rotatingResultMarkup(room, this.seat, button));
        return;
      }
      this.page(
        `<section class="collector-result ${won ? "triumph" : ""}"><h2>${room.winner == null ? "Match ended" : won ? "Match won!" : "Match lost"}</h2><p>${room.score.join(" – ")}${loop ? ` · First to ${room.target} wins` : ""}</p>${ratingChange(this)}<p>${esc(loop && room.ended && room.ended !== "Match ended" ? room.ended : room.reason)}</p>${button("New draft", "new-draft")}${button("Return to menu", "exit-now")}</section>`,
      );
      return;
    }
    if (this.mode === "siding") {
      this.page(
        `<section class="tag-join-screen"><h2>Game complete</h2><p>Match score: ${this.room.score.join(" – ")}</p><p>Your deck stays unchanged. ${this.room.chooser === this.seat ? "You" : "Your opponent"} will go first.</p>${button(this.room.ready[this.seat] ? "Waiting for opponent…" : "Next duel", "next", this.room.ready[this.seat] ? "disabled" : "")}</section>`,
      );
      return;
    }
    if (this.mode === "home") {
      this.resetSelection();
      return;
    }
    if (this.mode === "reconnect") {
      this.page(
        `<p>${esc(this.status)}</p>${button("Retry reconnect", "retry-reconnect")}${button("Back to characters", "forget-session")}`,
      );
      return;
    }
    if (this.mode === "paused") {
      this.page(
        `<section class="tag-join-screen"><h2>Waiting for opponent</h2><p>Your draft is saved. Play resumes when both players reconnect.</p></section>`,
      );
      return;
    }
    super.render();
    const title = this.root.querySelector("header h1");
    if (title) title.textContent = "Draft Duels";
    this.root.querySelector('[data-collector="help"]')?.remove();
  }
  // Quick Match driver. The ticket registers a new Draft duelist once, like Host and Join; host and join are their calls,
  // unlisted, with the queue's room settings. A room nobody reached is left and the character select comes back.
  startQuickMatch(character) {
    this.quick?.cancel();
    let ready = null;
    this.quick = new QuickMatch({
      mode: "draft",
      attr: "data-collector",
      dialog: (title, html) => this.dialog(title, html),
      endpoint: async () => this.endpoint,
      ticket: () =>
        this.queued(async () => {
          if (this.room && this.room.phase !== "complete")
            throw Error("Finish your active match first.");
          if (!ready || ready !== this.duelist) {
            this.duelist = {
              id: crypto.randomUUID(),
              token: crypto.randomUUID() + crypto.randomUUID(),
              character,
              variant: this.variantFor(character),
              name: draftName(this.content.characters[character]),
              elo: draftRating(),
              pool: [],
              deck: { main: [], side: [], extra: [] },
            };
            this.save();
            await this.register();
            ready = this.duelist;
          }
          return {
            id: this.duelist.id,
            name: this.duelist.name,
            character,
            size: 2,
            noRelics: false,
            starterRelics: false,
            // The queue pairs close ratings first (queue.mjs).
            elo: draftRating(),
            version: roomVersion(replayVersion),
          };
        }),
      nameOf: (player) => playerLabel(player, this.content),
      portrait: (player) => {
        const characterInfo = this.content.characters[player.character];
        return characterInfo
          ? `<img src="assets/${characterInfo.sprite}" alt="">`
          : "";
      },
      // Always a plain 1v1 room with relics and no starter relics (user, 2026-12-14), whatever the queue's settings say.
      host: () =>
        this.queued(async () => {
          ready = null;
          // quick: the Worker gives the room Quick Match's shorter reconnect time (hub.mjs QUICK_ALLOWANCE).
          await this.accept(await this.api("host", { quick: true }));
          this.schedule();
          return this.room?.code;
        }),
      join: (code) =>
        this.queued(async () => {
          ready = null;
          await this.accept(await this.api("join", { code }));
          this.schedule();
        }),
      arrived: () =>
        !!this.room && this.room.players?.length >= roomSize(this.room),
      // A joiner sees the host (seat 0) live on the match hub (dead rooms, Dec 10).
      hostHere: () =>
        !!this.room &&
        this.hubInfo?.code === this.room.code &&
        !!this.hubInfo.online?.[0],
      abandon: () =>
        this.queued(async () => {
          if (this.room?.phase === "waiting")
            await this.api("leave", { close: true });
          // The search goes on with the same ticket, so its next match needs the registered duelist (found 2026-12-30:
          // "Cannot read properties of null (reading 'id')" once a player had left).
          const registered = this.duelist;
          this.resetSelection();
          this.duelist = ready = registered;
        }),
    });
    this.quick.start();
  }
  // Closes the pack screen and the resize listener on top of CollectorUI.destroy().
  destroy() {
    super.destroy();
    clearTimeout(this.surrenderTimer);
    closeOutEditor(this);
    removeOnslaughtHud();
    this.closePacks?.();
    this.closePacks = null;
    if (this.onResize) window.removeEventListener("resize", this.onResize);
  }
  // Deck as pool indices (the pool can hold several copies of one card); the saved deck stays card IDs.
  // this.picked: pool indexes in the deck.
  pickedFromDeck() {
    const deck = this.duelist.draftDeck ||
        this.duelist.deck || { main: [], extra: [] },
      used = new Set(),
      picked = [];
    for (const id of [...(deck.main || []), ...(deck.extra || [])]) {
      const index = this.duelist.pool.findIndex(
        (poolId, poolIndex) => poolId === id && !used.has(poolIndex),
      );
      if (index >= 0) {
        used.add(index);
        picked.push(index);
      }
    }
    return withinLists(picked, roomLists(this), (index) =>
      this.listedName(this.duelist.pool[index]),
    );
  }
  // The name the ban and limit lists know a card by: none for Random Pack cards, which only the clients know.
  listedName = (id) => (isRandomId(id) ? undefined : this.cardById(id)?.name);
  // Converts this.picked into a deck object. Fusion Monsters (TYPE_FUSION) go to the Extra Deck.
  deckFromPicked() {
    const pool = this.duelist.pool,
      card = (id) => this.cardById(id),
      ids = this.picked.map((i) => pool[i]);
    return {
      main: ids.filter((id) => !isExtraDeckCard(card(id))),
      side: [],
      extra: ids.filter((id) => isExtraDeckCard(card(id))),
    };
  }
  // Card lookup by id (index built on first use).
  cardById(id) {
    this.cardIndex ??= new Map(
      [...this.content.cards, ...(this.content.onslaughtCards || [])].map(
        (card) => [card.id, card],
      ),
    );
    return this.cardIndex.get(id);
  }
  // The "run" object the shared deck editor expects: the pool, the relics in play, and where this round's new cards start (for the NEW marker).
  deckRun() {
    const pool = this.duelist.pool,
      room = this.room,
      fresh =
        room?.loop && room.round > 0
          ? pool.length -
            (this.duelist.shop?.gained ??
              (this.duelist.packs || []).flat().length)
          : pool.length;
    return {
      pool,
      artifacts: this.duelRelics(room || {}),
      curses: [],
      challenge_level: 0,
      new_cards_from: fresh,
    };
  }
  // Redraws the editor when the window width crosses the split-view threshold.
  checkDeckSplit() {
    if (
      updateDeckSplit(
        this,
        this.editorRoot.querySelector(".draft-online-scroll"),
      )
    )
      this.renderEditor();
  }
  // The deck editor between duels (shared pieces in deck-editor-view.js).
  renderEditor() {
    const root = this.editorRoot,
      // The arrow leads back to the shop or the duel; otherwise it says that the player is ready.
      returnTo = this.outEditor
        ? "duel"
        : this.room?.phase === "shopping"
          ? "shop"
          : null;
    const pool = this.duelist.pool,
      picked = (this.picked ||= this.pickedFromDeck()),
      run = this.deckRun(),
      info = this.content.artifactInfo,
      lookup = (id) => this.cardById(id),
      min = this.minDeck();
    const main = picked.filter((i) => !isExtraDeckCard(lookup(pool[i]))).length,
      extra = picked.length - main,
      ok =
        this.validateDeck(this.deckFromPicked(), pool, this.roomCards())
          .length === 0;
    const order = deckOrder(this, {
        pool,
        selected: picked,
        lookup,
        run,
        info,
        searchKey: DECK_SEARCH,
      }),
      inDeck = new Set(picked);
    // One deck editor tile for pool index i.
    const cardMarkup = (i) =>
      deckCardButton({
        id: pool[i],
        index: i,
        card: lookup(pool[i]),
        run,
        info,
        image: this.image,
        selected: inDeck.has(i),
        attrs: 'data-collector="toggle"',
        extra: cardLimitMark(this, this.listedName(pool[i])),
      });
    const scroller = root.querySelector(".draft-online-scroll"),
      keep = scroller ? saveDeckScroll(scroller) : null;
    root.innerHTML = `<div class="page draft-deck-page"><header><h2>Draft Duels</h2>${this.outEditor ? "" : chatSlot()}<div class="tools">${button("Back", "back")}</div></header><div class="scroll draft-scroll draft-online-scroll"><div class="draft-summary"><div><p class="draft-count">${main} / ${min}+ minimum main ${deckKindsMarkup(
      picked
        .map((i) => lookup(pool[i]))
        .filter((c) => c && !isExtraDeckCard(c))
        .map((c) => Number(c.data.type)),
    )} · ${extraDeckMarkup(extra)}${/* 50K survey, Dec 10: Attribute/Type counts as in solo */ deckTraitsLine(picked.map((i) => lookup(pool[i])).filter((card) => card && !isExtraDeckCard(card)))}</p><p class="draft-inspect-help">Tap to select · Hold to inspect</p>${this.room?.relics?.[this.seat]?.length ? `<div class="draft-editor-relics draft-relic-set">${this.relicIcons(this.seat)}</div>` : ""}</div><button class="tag-choose-opponent draft-next deck-count-arrow" ${returnTo ? `data-collector="home" aria-label="${main}/${min}+ main deck cards — Back to the ${returnTo}"` : `data-collector="ready-draft" ${ok && this.paired() ? "" : "disabled"} aria-label="${main}/${min}+ main deck cards — Ready for Duel"`}><span><span class="tag-next-label"><strong>${main}/${min}+</strong></span></span></button></div>${deckToolbar(this, { searchKey: DECK_SEARCH, sorts: DRAFT_DECK_SORTS, idPrefix: "draft-online", action: (label, name, attrs) => button(label, name, attrs) })}${deckCardsArea(this, order, picked, cardMarkup, { run: { ...run, card_mods: undefined }, attr: "data-index", extra: 'data-collector="toggle"' })}</div></div>`;
    if (keep)
      restoreDeckScroll(root.querySelector(".draft-online-scroll"), keep);
    wireDeckToolbar(root, this, {
      searchKey: DECK_SEARCH,
      cards: () => pool.map(lookup),
      idPrefix: "draft-online",
      render: () => this.renderEditor(),
    });
    deckReadyFeedback(root, main, min, this);
    this.checkDeckSplit();
  }
  // Adds or removes one pool card. Limits: three copies of a name (Random Pack cards exempt), Fusion Deck 0-15, Main Deck up to 60.
  toggleCard(i) {
    const pool = this.duelist.pool,
      lookup = (id) => this.cardById(id),
      card = lookup(pool[i]);
    if (!card) return;
    const at = this.picked.indexOf(i);
    if (at >= 0) this.picked.splice(at, 1);
    else {
      const ids = this.picked.map((index) => lookup(pool[index])),
        fusion = isExtraDeckCard(card),
        limit = copyLimit(roomLists(this), card.name);
      if (
        !isRandomId(card.id) &&
        ids.filter(
          (other) => other?.name === card.name && !isRandomId(other.id),
        ).length >= limit
      )
        throw Error(
          limit === 3
            ? `Maximum three copies of ${card.name}.`
            : limit
              ? `${card.name} is limited to ${limit}.`
              : `${card.name} is banned.`,
        );
      if (fusion && ids.filter((other) => isExtraDeckCard(other)).length >= 15)
        throw Error("Extra Deck may contain 0–15 cards.");
      if (
        !fusion &&
        ids.filter((other) => !isExtraDeckCard(other)).length >= 60
      )
        throw Error("Main Deck may contain up to 60 cards.");
      const [problem] = onslaughtDeckErrors(
        { main: [...ids.map((other) => other?.id), card.id] },
        this.ownCards(),
      );
      if (problem) throw Error(problem);
      this.picked.push(i);
    }
    this.saveDeck();
  }
  // Stores the edited deck as the draft deck.
  saveDeck() {
    this.draft = this.deckFromPicked();
    this.duelist.draftDeck = structuredClone(this.draft);
    this.save();
    this.noteDeckChange();
  }
  // Which cards the shop's bans and limits changed, once per shop.
  showListNews() {
    if (!this.room.onslaught || this.newsRound === this.room.round) return;
    this.newsRound = this.room.round;
    const news = listNewsMarkup(this);
    if (news) this.dialog("Changes to the ban list", news);
  }
  // The boosters a purchase in the shop brought. If the shop closed meanwhile, the deck editor comes next.
  openBoughtPacks() {
    const packs = this.duelist.packs.map((cards, i) => ({
      id: this.duelist.packIds[i],
      cards,
    }));
    this.closePacks?.();
    this.closePacks = this.packCloser(
      this.openPacks(
        packs,
        () => {
          this.closePacks = null;
          if (this.alive && this.room?.phase === "drafting")
            this.enqueue(async () => {
              await this.action("edit");
              this.showListNews();
            });
        },
        ownedBefore(this.duelist.pool, packs),
      ),
    );
  }
  // Loads the saved deck into the editor. Filters are cleared once per round.
  startEditor() {
    this.picked = this.pickedFromDeck();
    this.draft = this.deckFromPicked();
    this.deckOrderKey = null;
    const round = this.room?.round || 0;
    if (this.editorRound !== round) {
      this.editorRound = round;
      resetDeckFilters(this, DECK_SEARCH, false);
    }
  }
  // The deck editor's own buttons. False for any other.
  editorAction(action, el) {
    if (action === "toggle") {
      if (el.dataset.stackClear)
        for (const i of el.dataset.stackClear.split(",").map(Number))
          this.toggleCard(i);
      else this.toggleCard(+el.dataset.index);
      this.renderEditor();
      return true;
    }
    if (action === "deck-filter") {
      this.deckFilter = el.dataset.filter;
      this.renderEditor();
      return true;
    }
    if (action === "deselect-all") {
      this.dialog(
        "Deselect all?",
        `<p>Take every card out of your deck?</p>${button("Deselect all", "deselect-all-confirm", 'class="primary"')}`,
      );
      return true;
    }
    if (action === "deselect-all-confirm") {
      document.querySelector("dialog[open]")?.close();
      this.picked = [];
      this.saveDeck();
      this.renderEditor();
      return true;
    }
    return false;
  }
  // Every data-collector button lands here. Guards first (both players must be connected, the draft must be running), then the
  // editor actions, the host options, character select, Quick Match, host/join, packs, picking, match end and leaving.
  // Unknown actions go to CollectorUI.action().
  async action(action, el = { dataset: {} }) {
    if (await saveAction(this, action, el)) return;
    if (action === "view-deck") {
      this.viewDeck();
      return;
    }
    if (action === "inspect-pack") {
      if (this.mode === "characters" && el.dataset.pack)
        this.inspectOffer("pack", el.dataset.pack);
      return;
    }
    if (
      [
        "open-ready",
        "ready-draft",
        "next",
        "confirm-pick",
        "continue-match",
      ].includes(action) &&
      !this.paired()
    )
      throw Error("Waiting for both players to connect.");
    if (
      [
        "packs",
        "edit",
        "toggle",
        "deselect",
        "add",
        "remove",
        "section",
        "search",
        "sort",
        "filter",
        "deck-filter",
        "deselect-all",
        "deselect-all-confirm",
      ].includes(action) &&
      (!["drafting", "shopping"].includes(this.room?.phase) ||
        this.room.players.length !== roomSize(this.room))
    )
      throw Error("Wait until both players start the draft.");
    if (
      ["packs", "edit"].includes(action) &&
      this.room?.phase !== "shopping" &&
      (this.room?.phase !== "drafting" || this.room.ready?.[this.seat])
    )
      throw Error("Wait until both players are ready to open boosters.");
    if (action === "edit") {
      this.startEditor();
      this.mode = "editor";
      this.render();
      return;
    }
    if (this.mode === "editor" && this.editorAction(action, el)) return;
    if (action === "help") {
      this.dialog(
        "Draft Duels",
        "<p>Choose a character, open their four starting boosters plus one booster each from three other duelists' packs, and build a deck of at least 20 cards. After each duel both players draft: the loser picks one relic and one character pack (three boosters) first, then the winner. The minimum deck grows to 30, then 40 cards. Relics are active in every later duel. First to 3 wins takes the match; if both agree, play on to 6, 9 and more. Maximum three copies by card name, no banned list or siding, 8,000 LP each.</p><p>Quick Match finds an opponent for a 1v1 room with relics, no starter relics, first to 3 wins. Host opens a window where you choose the room: 1v1, 2v2 or a mode for three or four players, relics on or off, starter relics, and tournament rules.</p><p>Rotating 1v1: three or four players duel 1v1 in turn, every pairing once a cycle, while the others watch. Winning all of your duels in a cycle wins the match; if nobody does, everyone drafts and a new cycle starts. A drawn duel counts for nobody, and a player who is away when their duel starts forfeits it.</p><p>With relics off, the Draft Screen offers character packs only and every duel is played without relics. With Starter relics, each player also plays their duelist’s starter relic in every duel. A starter relic that only works outside duels is replaced by a duel relic that suits the duelist.</p><p>Tournament rules: a time limit for each deck-building phase (at 0:00 your deck is filled up from your card pool and you are ready), a turn limit (when the last turn ends, more LP wins; equal LP is a draw), a longer reconnect time, and whether running out of turn time loses the duel or the whole match.</p><p>Advanced settings: the wins that take the match, how many relics and packs each Draft Screen offers, boosters per pack, a pick timer, starting LP, how many Draft Screens offer relics, and whether relic sets fuse. Shadow relics are never offered in Draft Duels.</p>",
      );
      return;
    }
    // The Host window (hostMarkup): one choice per row; turning relics off turns starter relics off too.
    if (action === "host-set") {
      const key = el.dataset.key;
      let value;
      try {
        value = JSON.parse(el.dataset.value);
      } catch {
        return;
      }
      if (
        !(key in QUICK_SETTINGS) ||
        (RELIC_ONLY.has(key) && !this.hostSettings.relics)
      )
        return;
      this.hostSettings = { ...this.hostSettings, [key]: value };
      // Relics off: the settings that need relics go back to Quick Match's. A new room size has other offer sizes.
      if (key === "relics" && !value)
        for (const k of RELIC_ONLY) this.hostSettings[k] = QUICK_SETTINGS[k];
      if (key === "size")
        Object.assign(this.hostSettings, { relicOffer: 0, packOffer: 0 });
      if (key === "players")
        Object.assign(this.hostSettings, {
          relicOffer: 0,
          packOffer: 0,
          ...onslaughtPlayersChosen(value, this.hostSettings),
        });
      this.showHostWindow();
      return;
    }
    // Tournament rules and Advanced settings fold open and closed (hostMarkup fold).
    if (action === "host-fold") {
      const name = el.dataset.fold;
      if (name !== "tournament" && name !== "advanced") return;
      this.hostOpen = { ...this.hostOpen, [name]: !this.hostOpen?.[name] };
      this.showHostWindow();
      return;
    }
    if (action === "host-reset") {
      this.hostSettings = { ...QUICK_SETTINGS };
      this.showHostWindow();
      return;
    }
    if (action === "incompatible-list") {
      this.dialog(INCOMPATIBLE_TITLE, incompatibleMarkup(this));
      return;
    }
    if (action === "incompatible-inspect") {
      this.inspectOffer(el.dataset.kind, el.dataset.id);
      return;
    }
    if (action === "starter-random") {
      this.dialog(
        "Random starter relic",
        `<p>Fortune's Favorite: one of these relics, drawn when the draft starts.</p><div class="draft-relic-set">${STARTER_RANDOM_POOL.map((key) => this.relicIcon(key)).join("")}</div>`,
      );
      return;
    }
    // Tap one slot, then another (the click after a drag is ignored); a drag goes straight to move-slot.
    if (action === "slot") {
      if (!this.canArrange() || Date.now() - (this.droppedAt || 0) < 400)
        return;
      const slot = +el.dataset.slot,
        slots = this.room.slots || [0, 1, 2, 3];
      if (this.slotPick == null) {
        if (slots[slot] != null) {
          this.slotPick = slot;
          this.render();
        }
        return;
      }
      const from = this.slotPick;
      this.slotPick = null;
      if (from === slot) {
        this.render();
        return;
      }
      return this.action("move-slot", {
        dataset: { from: String(from), to: String(slot) },
      });
    }
    if (action === "move-slot") {
      this.slotPick = null;
      if (!this.canArrange()) return;
      await this.accept(
        await this.api("move", { from: +el.dataset.from, to: +el.dataset.to }),
      );
      this.schedule();
      return;
    }
    if (action === "select-character") {
      this.selectedCharacter = +el.dataset.character;
      this.render();
      return;
    }
    // Random: any character Draft Duels lets you play, like a tap on its portrait (random-character.js).
    if (action === "random-character") {
      if (this.mode !== "characters") return;
      const pool = this.content.playable.filter((i) =>
        draftCharacterOpen(
          this.content.characters[i],
          alternateUnlocked(this.profile, i),
        ),
      );
      this.selectedCharacter = pickRandomCharacter(
        pool,
        this.selectedCharacter,
      );
      this.render();
      this.root
        .querySelector(
          `.roster .portrait[data-character="${this.selectedCharacter}"]`,
        )
        ?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (action === "choose-variant") {
      const character = this.selectedCharacter ?? this.content.playable[0];
      if (
        !alternateUnlocked(this.profile, character) ||
        draftBlocked(
          this.content.characters[character],
          +el.dataset.variant ? 1 : 0,
        )
      )
        return;
      this.variants = {
        ...this.variants,
        [character]: +el.dataset.variant ? 1 : 0,
      };
      this.render();
      return;
    }
    // Quick Match (user, 2026-12-10; quick-match.js): always 1v1, relics on, no starter relics, first to 3 wins (user,
    // 2026-12-14); the Host window's settings apply to Host only. "Search again" in the window sends 'quick'.
    if (action === "draft-quick" || action === "quick") {
      if (this.mode !== "characters") return;
      const character = this.selectedCharacter ?? this.content.playable[0];
      if (
        draftBlocked(
          this.content.characters[character],
          this.variantFor(character),
        )
      )
        throw Error("This loadout is not available in Draft Duels.");
      this.startQuickMatch(character);
      return;
    }
    if (action === "quick-cancel") {
      this.quick?.cancel();
      return;
    }
    if (action === "draft-host") {
      if (this.mode !== "characters") return;
      const character = this.selectedCharacter ?? this.content.playable[0];
      if (
        draftBlocked(
          this.content.characters[character],
          this.variantFor(character),
        )
      )
        throw Error("This loadout is not available in Draft Duels.");
      this.hostSettings = { ...QUICK_SETTINGS };
      this.hostOpen = { tournament: false, advanced: false };
      this.showHostWindow();
      return;
    }
    if (action === "host-confirm" || action === "draft-join") {
      if (this.mode !== "characters") return;
      if (action === "host-confirm")
        document.querySelector("dialog[open]")?.close();
      const character = this.selectedCharacter ?? this.content.playable[0];
      if (
        draftBlocked(
          this.content.characters[character],
          this.variantFor(character),
        )
      )
        throw Error("This loadout is not available in Draft Duels.");
      this.duelist = {
        id: crypto.randomUUID(),
        token: crypto.randomUUID() + crypto.randomUUID(),
        character,
        variant: this.variantFor(character),
        name: draftName(this.content.characters[character]),
        elo: draftRating(),
        pool: [],
        deck: { main: [], side: [], extra: [] },
      };
      this.save();
      await this.register();
      if (action === "draft-join") {
        this.mode = "join";
        (this.roomBrowser ??= new RoomBrowser()).reset();
        this.render();
        this.loadRooms();
        return;
      }
      const h = this.hostSettings,
        starters = h.relics && h.starters,
        rules = tournamentRules(h),
        advanced = advancedRules(
          h.relics
            ? h
            : { ...h, relicOffer: 0, noFusions: false, relicRounds: 0 },
          roomPlayers(h),
        );
      if (h.size === ONSLAUGHT) {
        await this.accept(
          await this.api("host", {
            ...onslaughtHostBody(h),
            ...listingBody(this.duelist.name),
          }),
        );
        this.schedule();
        return;
      }
      await this.accept(
        await this.api("host", {
          ...(h.relics ? {} : { noRelics: true }),
          ...(starters ? { starterRelics: true } : {}),
          ...(h.size === 4 ? { size: 4 } : {}),
          ...(h.size === ROTATING ? { size: h.players, rotating: true } : {}),
          ...rules,
          ...advanced,
          ...listingBody(this.duelist.name),
        }),
      );
      // A rooms Worker from before 2026-12-01 (starter relics) or 2026-12-19 (tournament rules) ignores the option: the lobby
      // says so instead of playing without it silently.
      this.starterMissing =
        starters && this.room && !this.room.starterRelics
          ? this.room.code
          : null;
      this.rulesMissing =
        Object.keys(rules).length && this.room && !hasTournamentRules(this.room)
          ? this.room.code
          : null;
      this.advancedMissing =
        Object.keys(advanced).length &&
        this.room &&
        !hasAdvancedRules(this.room)
          ? this.room.code
          : null;
      if (this.starterMissing || this.rulesMissing || this.advancedMissing)
        this.render();
      this.schedule();
      return;
    }
    if (action === "join-room") {
      const result = await this.api("join", {
        code: this.codeToJoin(el),
        watch: true,
      });
      if (this.spectate(result.spectate, true)) return;
      await this.accept(result);
      this.schedule();
      return;
    }
    if (action === "packs") {
      const key = this.packsKey(),
        packs = (this.duelist.packs || []).map((cards, i) => ({
          id: this.duelist.packIds[i],
          cards,
        }));
      this.closePacks?.();
      this.closePacks = this.packCloser(
        this.openPacks(
          packs,
          () => {
            this.closePacks = null;
            if (!this.alive || this.room?.phase !== "drafting") return;
            this.duelist.packsFinishedRoom = key;
            this.save();
            // The AFK limit starts when the boosters are open.
            this.noteDeckChange();
            this.enqueue(() => this.action("edit"));
          },
          ownedBefore(this.duelist.pool, packs),
        ),
      );
      return;
    }
    if (action === "choose-relic" || action === "choose-pack") {
      if (this.mode !== "picking" || Date.now() - (this.heldAt || 0) < 700)
        return;
      if (el.getAttribute?.("aria-disabled") === "true") return;
      this.choice ??= {};
      this.choice[action === "choose-relic" ? "relic" : "pack"] =
        +el.dataset.index;
      this.lastChoice = el.dataset;
      this.render();
      return;
    }
    if (action === "shop-mark") {
      if (Date.now() - (this.heldAt || 0) < 700) return;
      if (el.getAttribute?.("aria-disabled") === "true") return;
      toggleMark(this, +el.dataset.index);
      this.render();
      return;
    }
    if (action === "midpoint") {
      await this.accept(
        await this.api("midpoint", { index: Number(el.dataset.index) }),
      );
      return;
    }
    if (action === "shop-buy") {
      const show = purchaseShow(this);
      await this.accept(await this.api("shop-buy", purchase(this)));
      show();
      if (this.duelist.packs.length) this.openBoughtPacks();
      this.schedule();
      return;
    }
    if (action === "shop-poke") {
      pokeShopkeeper();
      return;
    }
    if (action === "shop-tab") {
      this.shopTab = el.dataset.tab;
      this.render();
      return;
    }
    if (action === "shop-list-mark") {
      markChange(this, el.dataset);
      this.render();
      return;
    }
    // A card on the Ban list tab: its details (its buttons choose it).
    if (action === "shop-list-card") {
      if (Date.now() - (this.heldAt || 0) >= 700)
        this.inspectOffer("card", el.dataset.id);
      return;
    }
    if (action === "shop-reroll") {
      const show = el.dataset.row ? null : rerollShow(this);
      await this.accept(await this.api("shop-reroll", { row: el.dataset.row }));
      show?.();
      this.schedule();
      return;
    }
    if (action === "shop-done" || action === "shop-back") {
      await this.accept(
        await this.api("shop-done", { value: action === "shop-done" }),
      );
      this.schedule();
      return;
    }
    if (action.startsWith("hex-")) {
      await hexAction(this, action, el);
      return;
    }
    if (action === "standings") {
      this.dialog("Standings", standingsMarkup(this));
      return;
    }
    if (action === "inspect-relic") {
      const { relic, seat } = el.dataset;
      this.inspectRelic(relic, seat ? Number(seat) : undefined);
      return;
    }
    if (action === "confirm-pick") {
      const choice = this.choice || {};
      if (this.room?.noRelics || !this.room?.offer?.relics?.length) {
        if (choice.pack === undefined)
          throw Error("Choose one character pack.");
        await this.accept(await this.api("pick", { pack: choice.pack }));
        this.schedule();
        return;
      }
      if (choice.relic === undefined || choice.pack === undefined)
        throw Error("Choose one relic and one character pack.");
      await this.accept(
        await this.api("pick", { relic: choice.relic, pack: choice.pack }),
      );
      this.schedule();
      return;
    }
    if (action === "continue-match") {
      await this.accept(await this.api("continue", { value: true }));
      this.schedule();
      return;
    }
    if (action === "end-match") {
      await this.accept(await this.api("continue", { value: false }));
      return;
    }
    if (action === "open-ready") {
      await this.accept(await this.api("open-ready"));
      this.schedule();
      return;
    }
    if (action === "ready-draft") {
      await this.sync(
        await this.api("deck", {
          deck: this.duelist.draftDeck || this.duelist.deck,
        }),
      );
      const result = await this.api("ready");
      this.mode = "waiting";
      await this.accept(result);
      this.schedule();
      return;
    }
    if (action === "retry-reconnect") {
      await this.initialize();
      return;
    }
    if (action === "forget-session") {
      this.resetSelection();
      return;
    }
    if (action === "new-draft") {
      if (this.room && this.room.phase !== "complete")
        throw Error("Finish your active match first.");
      this.resetSelection();
      return;
    }
    if (action === "next") {
      await this.accept(await this.api("next"));
      this.schedule();
      return;
    }
    if (action === "copy-draft-rejoin") {
      const link = this.room?.onslaught && this.rejoinLink();
      const status = document.querySelector(
        "dialog[open] [data-draft-copy-status]",
      );
      if (link && status) {
        try {
          await navigator.clipboard.writeText(link);
          status.textContent =
            "Rejoin link copied. Open it and select Draft Duels.";
        } catch {
          status.textContent = "Could not copy the rejoin link.";
        }
      }
      return;
    }
    if (action === "leave") {
      if (this.leaveEarly()) return;
      if (
        this.room?.loop &&
        this.room.game > 0 &&
        this.room.phase !== "decided"
      ) {
        this.leaveDialog(
          "Leave the match?",
          `<p>${isTeamRoom(this.room) ? "Leaving now gives the other team the match win, for you and your partner." : roomSize(this.room) > 2 ? "Leaving now ends the match for everyone, with no winner." : "Leaving now gives your opponent the match win."}</p>` +
            button("Leave match", "leave-now"),
        );
        return;
      }
      await this.api("leave");
      this.resetSelection();
      return;
    }
    // Leaves during the first draft and exits, keeping this duelist saved: reopening Draft Duels takes the seat back.
    if (action === "step-away") {
      document.querySelector("dialog[open]")?.close();
      try {
        await this.api("leave");
      } catch (error) {
        console.warn("Draft leave:", error.message);
      }
      this.destroy();
      await this.onExit();
      return;
    }
    if (action === "cancel-room") {
      document.querySelector("dialog[open]")?.close();
      await this.api("leave", { close: true });
      this.resetSelection();
      return;
    }
    if (action === "leave-now") {
      document.querySelector("dialog[open]")?.close();
      await this.api("leave");
      this.resetSelection();
      return;
    }
    if (action === "home" || action === "roster") {
      if (this.room) {
        this.mode = ["picking", "shopping", "midpoint", "decided"].includes(
          this.room.phase,
        )
          ? this.room.phase
          : "waiting";
        this.render();
      } else this.resetSelection();
      return;
    }
    if (action === "back" || action === "exit") {
      if (this.mode === "editor") {
        this.mode = this.room?.phase === "shopping" ? "shopping" : "waiting";
        this.render();
        return;
      }
      if (this.mode === "join" || this.mode === "reconnect") {
        this.resetSelection();
        return;
      }
      if (
        this.room &&
        this.room.loop &&
        this.room.game > 0 &&
        this.room.phase !== "complete" &&
        this.room.phase !== "duel"
      ) {
        this.leaveDialog(
          "Leave Draft Duels?",
          `<p>${this.reconnectNote("Your match is saved.")}</p>${this.room.phase === "decided" ? "" : `<p>${!isTeamRoom(this.room) && roomSize(this.room) > 2 ? "If you leave the match now, it ends for everyone." : "If you leave the match now, your opponent wins it."}</p>`}${button("Leave and reconnect later", "exit-now")}${this.room.phase === "decided" ? "" : button("Leave match", "leave-now")}`,
        );
        return;
      }
      if (this.room && ["waiting", "drafting"].includes(this.room.phase)) {
        if (this.leaveEarly()) return;
        await this.api("leave");
        this.resetSelection();
        return;
      }
      if (this.room && this.room.phase !== "complete") {
        this.leaveDialog(
          "Leave Draft Duels?",
          `<p>${this.reconnectNote("Your room is saved.")}</p>${button("Leave and reconnect later", "exit-now")}`,
        );
        return;
      }
      if (this.mode === "result") {
        this.resetSelection();
        return;
      }
      this.destroy();
      await this.onExit();
      return;
    }
    return super.action(action, el);
  }
}
