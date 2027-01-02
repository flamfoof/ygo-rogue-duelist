// The online co-op screens (Tag duels, 2 players): lobby and room list, character and save slot choice,
// draft, shop, trades, finale and ending, all driven by views the room host sends. Imported by mobile.js, which creates one TagUI
// per visit. Every button is a [data-tag="action"] element handled in TagUI.action(); the room session (tag-session.js)
// carries requests such as 'shop-cart', 'deck', 'trade-ack' to the host and returns the new view.
import { rewardIcon } from "../rewards/reward-icons.js";
import {
  loadoutCharacter,
  loadoutUnlocked,
  loadoutSelector,
} from "../campaign/loadouts.js";
import { RANDOM_PACK } from "../cards/random-cards.js";
import { relicEyeIcon } from "../relics/relic-eye-icon.js";
import {
  floppyIcon,
  deckSlots,
  slotFromDeck,
  deckFromSlot,
  withSlot,
  deckSlotsMarkup,
  saveOverMarkup,
} from "../deck/deck-slots.js";
import {
  randomCharacterButton,
  pickRandomCharacter,
} from "./random-character.js";
import {
  frameLevelName,
  deckCardMarkup,
  deckStats,
  attributeOrder,
} from "../relics/feedback-ui.js";
import { bountyBanner } from "../campaign/bounty-banner.js";
import {
  deckOrder,
  deckToolbar,
  deckCardsArea,
  wireDeckToolbar,
  resetDeckFilters,
  updateDeckSplit,
} from "../deck/deck-editor-view.js";
import { revealPrice } from "../relics/jar-relics.js";

import {
  deckMinimum,
  deckMaximum,
  mainDeckCount,
  fixedDeck,
  overCopyLimit,
  tapLimit,
  copyLimitToast,
} from "../deck/deck-minimum.js";
import { tapIntent, applyTaps, steadyTap } from "../deck/deck-stacks.js";

import { playUISound, playRerollSound } from "../audio/ui-sounds.js";
import { bossNameVoice } from "../duel/juice.js";

import { roomCodeControl } from "./room-code.js";
import {
  CODE_JOIN,
  CODE_WATCH,
  CODE_LENGTH,
  cleanCode,
  codeField,
  focusCodeField,
  isCode,
} from "./code-field.js";
import {
  choiceToLevel,
  firstHostSlot,
  levelChoiceOf,
  tagHostMarkup,
  tagLevelRow,
} from "./tag-host.js";

import {
  characterEntrance,
  captureCharacterEntrance,
  cancelCharacterEntrance,
} from "../campaign/character-entrance.js";

import { deckReadyFeedback } from "../duel/selection-feedback.js";

import { purchaseCoins } from "../audio/counter-audio.js";

import { polishShop } from "../duel/presentation-polish.js";
import { coinLabel } from "../shop/coin-label.js";

import {
  rememberedLevel,
  alternateUnlocked,
} from "../campaign/difficulty-preference.js";
import { canSkipShadow } from "../mods/mod-modes-ui.js";

import {
  encounterPortrait,
  routeRelicChip,
  shopCategoryAttrs,
  shopCategoryHint,
  hasSpyglass,
  bossRerollPrice,
  playEncounterReveal,
  playPortraitReveal,
  hourglassIcon,
  swordsIcon,
} from "../campaign/encounter-reveal.js";
import {
  acceptReveal,
  askReveal,
  redrawTile,
} from "../campaign/reveal-question.js";

import { shopRerollPrice, lastPlayed } from "../packs/experience-ui.js";

import { isShopUltra, announceShopUltra } from "../shop/shop-ultra.js";

import {
  curseIcons,
  curseDescription,
  curseInfoMarkup,
  cursedMarkup,
} from "../packs/experience-ui.js";

import {
  savedDeckSort,
  savedDeckStatus,
  rememberDeckSort,
  DEFAULT_DECK_SORT,
  DEFAULT_DECK_STATUS,
} from "../deck/deck-sort-preference.js";
import {
  searches,
  matchesSearch,
  openSearch,
  clearSearch,
  DECK_STATUS_OPTIONS,
  deselectIcon,
  deckSearchButtons,
  splitDeckMarkup,
  saveDeckScroll,
  restoreDeckScroll,
  deckSplitColumns,
  splitStyle,
} from "../cards/card-search.js";

import { relicImage, relicArtwork } from "../cosmetics/ui-art.js";
import {
  relicCard,
  relicLedger,
  permanentCurseEntries,
  fusionHint,
} from "../relics/relic-inspect.js";
import { pendingRelicChoice } from "../relics/choice-relics-ui.js";

import { TagSession } from "./tag-session.js";
import {
  coinSplit,
  CARTS_TOO_DEAR,
  isLargeTeam,
  lockPips,
  playerName,
  seatBadge,
  teammates,
  teamLobby,
  teamPickLine,
  teamShopLine,
} from "./tag-team-ui.js";
import {
  FinaleClock,
  clockMarkup,
  clockText,
  deckDraftKey,
  deckLocked,
  finaleDecksMarkup,
  finaleDecksOpen,
  finaleInSetup,
  tagDeckEditable,
} from "./tag-finale.js";
import {
  listingBody,
  setListed,
  RoomBrowser,
  afterListRefresh,
} from "./room-list.js";
import { replayVersion } from "../generated/replay-version.js";
import { roomVersion } from "../mods/mod-loader.js";
import { QuickMatch, deviceQueueId } from "./quick-match.js";
import * as juice from "../duel/juice.js";
import * as keeperTalk from "../shop/shopkeeper-talk.js";
import { ownedBadge } from "../shop/shop-badges.js";
import {
  isFavouritePack,
  favouritesFirst,
  packStar,
  favouritesInStock,
  favouritesClear,
} from "../packs/pack-favourites.js";
import {
  relicLockButton,
  relicLockClass,
  relicBanishButton,
  relicBanishPrice,
  relicBanishRequest,
} from "../relics/relic-lock.js";
import {
  cardMark,
  nextMark,
  markTile,
  paintMarks,
  packStarMark,
} from "../cards/card-marks.js";
import { searchMarks } from "../cards/card-search.js";
import {
  sharedCollection,
  partnerCardMarkup,
  requestCountMarkup,
  requestsAfterTap,
  PARTNER_STACK,
} from "./partner-cards.js";
import { isExtraDeckCard } from "../engine/extra-deck.js";
import { mountRunProgress } from "../campaign/run-progress.js";
import {
  mountRunCard,
  copyRunCard,
  saveRunCard,
  runCardName,
  runCardDeckButton,
  offerRunCardDeck,
  toggleRunCardDeck,
} from "../campaign/run-card.js";
import { assetURL } from "../core/startup-assets.js";
import { fitButtonLabels } from "../shop/label-fit.js";
import {
  deckKindsMarkup,
  extraDeckMarkup,
  deckTraitsLine,
} from "../deck/deck-counts.js"; // 50K survey, Dec 10: deckTraitsLine
import { ownedBefore } from "../packs/pack-opening.js";
import { explainOnlineError } from "./online-status.js";
import { syncOnlineChat, setChatPlace, chatSlot } from "./online-chat.js";

// Every deck scroller in the Tag deck tab: one grid, or both panes of the wide split (card-search.js).
// The sort choices of the deck tab (the same list as solo; see deck-sort-preference.js).
const TAG_DECK_SORTS = [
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
];
// The scrolling deck area (see the note above).
const tagDeckArea = (root) => root?.querySelector(".tag-deck-scroll");
// Search key of the trade screen's card search (TheLarvi, Discord Dec 25; user, 2026-12-27): names, effect text and the
// usual search-window filters, on top of the filter tabs. Cleared for each new trade.
const TRADE_SEARCH = "tag-trade";
// The trade grid scrolls in .tag-deck-scroll itself, which the deck scrollers skip, so a tap sent it to the top
// (Mugen101, Discord 2026-11-08). Every redraw keeps its place; a filter change starts at the top.
const tradeScroller = (root) =>
  root?.querySelector(".tag-trade .tag-deck-scroll");

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
// Too many copies of a card (Discord 2026-11-15: the status line was easy to miss): a pop-up naming each card.
// Title and body of the 'too many copies' pop-up; `over` is the list of cards over their limit, each with its own `limit`.
const copyLimitTitle = (over) =>
  over[0].limit === 1 ? "Only 1 copy of each card" : "Too many copies";
const copyLimitBody = (over, again = "press the swords again") =>
  `<p>${over.some((entry) => entry.limit !== over[0].limit) || over[0].limit === 0 || over[0].limit === 2 ? "Your Deck rules allow fewer copies of these cards." : over[0].limit === 1 ? "Singleton Pact: your Deck can contain only 1 copy of each card." : `Your Deck can contain at most ${over[0].limit} copies of a card.`}</p><ul class="copy-limit-list">${over.map((entry) => `<li><b>${entry.count} ×</b> ${esc(entry.name)}${entry.limit !== 3 ? ` (at most ${entry.limit})` : ""}</li>`).join("")}</ul><p>Remove the extra copies, then ${again}.</p>`;

// An unexpected Python failure leads with its last line and the deepest place it happened (Discord, Nov 15: a
// screenshot showed only the top of a long traceback, so the cause stayed unknown), then the full trace.
// Picks the last readable error line from a Python traceback.
const friendlyError = (error) => {
  const text = error?.message || String(error),
    matches = [
      ...text.matchAll(/(?:ValueError|RuntimeError|Error):\s*([^\n]+)/g),
    ];
  if (matches.length) return matches.at(-1)[1].trim();
  if (!/Traceback \(most recent call last\)/.test(text)) return text;
  const lines = text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    frames = [...text.matchAll(/File "([^"]+)", line (\d+), in (\S+)/g)],
    deep = frames.at(-1);
  return `${lines.at(-1)}${deep ? ` (${deep[1].split("/").pop()} line ${deep[2]}, ${deep[3]})` : ""}\n\n${text}`;
};

// Markup of a [data-tag] button; `extra` is more attributes.
// How long the resize listener waits before checking the split view again.
const RESIZE_DEBOUNCE_MS = 200;
// renderSoon's fallback when a WebView holds animation frames back.
const RENDER_FALLBACK_MS = 100;
// How long the finale's random rule pick is shown before the host settles it.
const FINALE_ROLL_MS = 1700;
// A shop cart is sent this long after the last tap, so a burst of taps is one message.
const CART_DELAY_MS = 250;
// Wait after a deck edit before the host gets it, so a run of taps is one message.
const SHARE_DECK_MS = 500;
// How long the room list request may take.
const ROOM_LIST_TIMEOUT_MS = 10000;
const button = (text, action, extra = "") =>
  `<button data-tag="${action}" ${extra}>${text}</button>`;
const exitIcon =
  '<svg class="navigation-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// localStorage 'tag-active-room' (the name must stay): the room the player is in (code, character, variant, level, mode,
// started, plus `at` = when saved), kept ROOM_MEMORY = 24 hours so the game can offer to rejoin it after a restart.
const ROOM_KEY = "tag-active-room",
  ROOM_MEMORY = 86400000;
// savedRoom / rememberRoom / forgetRoom: read, write and clear ROOM_KEY (a blocked localStorage is ignored).
const savedRoom = () => {
  try {
    return JSON.parse(localStorage.getItem(ROOM_KEY) || "null");
  } catch {
    return null;
  }
};
const rememberRoom = (room) => {
  try {
    localStorage.setItem(ROOM_KEY, JSON.stringify({ ...room, at: Date.now() }));
  } catch {}
};
const forgetRoom = () => {
  try {
    localStorage.removeItem(ROOM_KEY);
  } catch {}
};
// `content`, `profile` and the callbacks (dialog, inspect, showRewards, onDuel, onExit ...) come from mobile.js; `backend` is
// the Python bridge. State: screen, view (the last room view from the host), session (the connection), selection (ticked
// shop items), working (a request is in flight).
export class TagUI {
  // Card records by id: deck and trade views look cards up inside filters and sorts.
  cardById(id) {
    if (this.cardIndex?.source !== this.content.cards)
      this.cardIndex = {
        source: this.content.cards,
        byId: new Map(this.content.cards.map((card) => [card.id, card])),
      };
    return this.cardIndex.byId.get(id);
  }

  constructor({
    askCopycat = async () => {},
    spinOff = () => false,
    sound = () => {},
    tickSound = () => {},
    stopTick = () => {},
    root,
    content,
    profile,
    backend,
    image,
    inspect,
    inspectPack,
    dialog,
    showRewards,
    showScorecard,
    openPacks,
    onGoldenCards = () => {},
    onRelicChoices = async () => {},
    onDuel,
    onExit,
    onBack = async () => {},
    onView = () => {},
    onStatus = () => {},
    sleeve = () => null,
    randomCards = null,
    onRunMark = () => {},
    onSpectate = () => {},
    // The deck picked per duelist, shared with the New Run screen: Tag used to open on every duelist's first deck, whatever
    // was picked there (No Yesman, Discord 2026-12-30).
    variants = {},
  }) {
    Object.assign(this, {
      variants,
      askCopycat,
      spinOff,
      sound,
      tickSound,
      stopTick,
      root,
      content,
      profile,
      backend,
      image,
      inspect,
      inspectPack,
      dialog,
      showRewards,
      showScorecard,
      openPacks,
      onGoldenCards,
      onRelicChoices,
      onDuel,
      onExit,
      onBack,
      onView,
      onStatus,
      sleeve,
      randomCards,
      onRunMark,
      onSpectate,
    });
    this.desktop = !!new URLSearchParams(location.search).get("desktop");
    this.screen = "select";
    this.joinCode = "";
    this.character = profile.unlocked[0] ?? 0;
    this.level = rememberedLevel(profile, this.character);
    this.tab = "deck";
    this.deckFilter = "All";
    this.deckSort = savedDeckSort(TAG_DECK_SORTS);
    this.deckStatus = savedDeckStatus();
    this.packQueue = Promise.resolve();
    this.selection = new Set();
    this.status = "";
    this.working = false;
    this.alive = true;

    this.click = (e) => {
      const el = e.target.closest("[data-tag]");
      if (!el || !this.alive) return;
      e.stopImmediatePropagation();
      if (this.dragged) return;
      if (el.dataset.tag === "character") this.sound("flip", 0.25);
      else if (el.dataset.tag === "start") this.sound("activate", 0.4);
      this.action(el.dataset.tag, el).catch((error) => this.error(error));
    };

    document.addEventListener("click", this.click, true);

    this.cancelTradeHold = () => clearTimeout(this.tradeHold);
    this.down = (e) => {
      this.cancelTradeHold();
      this.origin = [e.clientX, e.clientY];
      this.dragged = false;
      const el = e.target.closest(
        '[data-tag="trade-card"], [data-tag="trade-request"], [data-tag="partner-card"], [data-tag="card"]',
      );
      if (el && root.contains(el) && !el.disabled && e.button === 0)
        this.tradeHold = setTimeout(() => {
          this.dragged = true;
          this.inspect(
            Number(el.dataset.id),
            el.dataset.tag === "card" ? Number(el.dataset.index) : null,
          );
        }, 500);
    };
    this.move = (e) => {
      if (
        this.origin &&
        Math.hypot(e.clientX - this.origin[0], e.clientY - this.origin[1]) > 10
      ) {
        this.dragged = true;
        this.cancelTradeHold();
      }
    };

    root.addEventListener("pointerup", this.cancelTradeHold);
    root.addEventListener("pointercancel", this.cancelTradeHold);
    root.addEventListener("scroll", this.cancelTradeHold, true);

    // UI Scale zooms the page, so the visible height is divided by --ui-scale like sizeModalViewport in mobile.js (2026-11-20).
    // A pinch or browser zoom shrinks visualViewport.height by its scale; times the scale it stays the unzoomed visible height
    // (still less the on-screen keyboard), so a zoomed phone no longer squeezes the Tag page (Discord Dec 17, mobile Tag trades).
    this.viewport = () => {
      const scale =
          parseFloat(
            document.documentElement?.style?.getPropertyValue("--ui-scale"),
          ) || 1,
        v = window.visualViewport;
      root.style.setProperty(
        "--tag-visible-height",
        (v ? v.height * (v.scale || 1) : innerHeight) / scale + "px",
      );
    };
    this.viewport();
    window.visualViewport?.addEventListener("resize", this.viewport);
    window.addEventListener("ygo-ui-scale", this.viewport);

    this.context = (e) => {
      const el = e.target.closest(
        '[data-tag="trade-card"], [data-tag="partner-card"], [data-tag="card"], [data-tag="pack"]',
      );
      if (!el || !this.alive) return;
      e.preventDefault();
      if (e.button !== 2 || e.pointerType === "touch" || el.disabled) return;
      this.cancelTradeHold();
      if (el.dataset.tag === "pack")
        this.action("pack", el).catch((error) => this.error(error));
      else
        this.inspect(
          Number(el.dataset.id),
          el.dataset.tag === "card" ? Number(el.dataset.index) : null,
        );
    };
    root.addEventListener("contextmenu", this.context);

    // On the document: a press in a window has to clear `dragged` too. Moving the mouse after a click set it, and the save
    // slots of Quick Match, in a window outside the root, then ignored every click (itch, 2026-12-30).
    document.addEventListener("pointerdown", this.down);
    root.addEventListener("pointermove", this.move);
    this.render();
  }

  // Connection stats for net-status.js (null when there is no session).
  netStatus() {
    const stats = this.session?.stats();
    return stats
      ? {
          online: stats.route !== "connecting",
          partnerOnline: stats.linked,
          rtt: stats.rtt,
          route: stats.route,
          partner: this.view?.duel?.mode === "pvp" ? "Opponent" : "Teammate",
          ...this.crewStatus(),
        }
      : null;
  }
  // With three or four players: the names of those who are missing and not replaced by the CPU.
  crewStatus() {
    const { crew, seat } = this.session;
    if (!crew || !isLargeTeam(this.view)) return {};
    const missing = teammates(this.view).filter(
      (other) =>
        !crew.shared.online.includes(other) && !crew.playsForCpu(other),
    );
    return seat === 0 || missing.length
      ? {
          partnerOnline: !missing.length,
          partner: missing
            .map((other) =>
              playerName(this.content, this.view.characters, other),
            )
            .join(", "),
        }
      : {};
  }
  // Shows an error as the status line and reports it to mobile.js; a server-trouble reason replaces it once known.
  error(error) {
    this.status = friendlyError(error);
    this.onStatus("error", this.status);
    if (this.view?.phase !== "duel") this.render();
    // Server trouble gets a plain reason (online-status.js), shown as soon as it is known.
    // A working server hands the raw message back: keep the short one (Discord Nov 15: a 4-copies deck showed a Python traceback).
    const shown = this.status,
      raw = String(error?.message || error || "");
    void explainOnlineError(error).then((text) => {
      if (
        !this.alive ||
        text === raw ||
        text === shown ||
        this.status !== shown
      )
        return;
      this.status = text;
      this.onStatus("error", text);
      if (this.view?.phase !== "duel") this.render();
    });
  }

  // True on the Join screen after a typed code did not work: its reason stands under the code field.
  correctingCode() {
    return !!this.typedJoin && this.screen === "join" && !this.session;
  }
  // The page frame (title with room code, tools, exit button) around `body`.
  header(body, tools = "", classes = "") {
    return `<div class="page tag-page ${classes}"><header><h2>Tag duels${this.session?.code && this.started() ? " · " + this.session.code : ""}</h2><div class="tools">${chatSlot("landscape")}${tools} ${button(exitIcon, "exit", 'class="navigation-icon-button" aria-label="Exit" title="Exit"')}</div></header>${this.status && !this.correctingCode() ? `<div class="tag-status" role="status">${esc(this.status)}</div>` : ""}${body}${this.session && (this.session.seat ?? this.session.peer.seat) === 0 && (!this.view || this.view.phase === "lobby") ? `<footer class="settings-footer">${button("Back", "back")}</footer>` : ""}</div>`;
  }

  // Wide screens: the deck tab splits into Deck and Collection panes, like solo (mobile.js checkDraftSplit).
  checkDeckSplit() {
    if (
      !this.deckSplitResize &&
      typeof window !== "undefined" &&
      window.addEventListener
    ) {
      this.deckSplitResize = true;
      let timer = 0;
      window.addEventListener(
        "resize",
        () => {
          clearTimeout(timer);
          timer = setTimeout(() => this.checkDeckSplit(), RESIZE_DEBOUNCE_MS);
        },
        { passive: true },
      );
    }
    const host = tagDeckArea(this.root),
      area = host?.querySelector(".draft-card-scroll");
    if (!area) return;
    if (updateDeckSplit(this, host)) this.render();
  }
  // After a duel only the type tab and the search reset; the reset button (all) also restores the default Sort and Deck status.
  resetDeckFilters(all = true) {
    resetDeckFilters(this, "tag-deck", all);
  }
  // Deck taps redraw on the next frame, so taps queued behind a slow redraw share one; the timer covers a WebView that holds frames back.
  renderSoon() {
    if (this.renderFrame) return;
    const run = () => {
      if (!this.renderFrame) return;
      clearTimeout(this.renderTimer);
      this.renderFrame = 0;
      if (this.alive) {
        this.tapRender = true;
        this.render();
      }
    };
    this.renderFrame = requestAnimationFrame(run);
    this.renderTimer = setTimeout(run, RENDER_FALLBACK_MS);
  }
  // Redraws the whole Tag screen now (cancels a pending renderSoon).
  render() {
    if (this.renderFrame) {
      cancelAnimationFrame(this.renderFrame);
      clearTimeout(this.renderTimer);
      this.renderFrame = 0;
    }
    // The deck re-sorts on every redraw but a tap's, as solo (snailfeet, Discord 2026-12-19: "real time sorting in tag
    // duels does not work"). The cached order (deck-editor-view.js deckOrder) only refreshed when a dropdown changed, so
    // an added card stayed at the end of the deck group through host updates until the sort was picked again.
    if (!this.tapRender) this.deckOrderKey = null;
    this.tapRender = false;

    this.updateRoomBadge();
    this.updateFinaleClock();
    syncOnlineChat(this);

    const scroll = saveDeckScroll(tagDeckArea(this.root)),
      trade = tradeScroller(this.root)?.scrollTop;

    this.renderContent();
    fitButtonLabels(this.root);

    restoreDeckScroll(tagDeckArea(this.root), scroll);
    const tradeArea = tradeScroller(this.root);
    if (tradeArea && trade) tradeArea.scrollTop = trade;
    this.checkDeckSplit();
  }

  // The boss-reward screen where the players pick a shadow relic.
  cursed() {
    const view = this.view,
      offer = view.run.cursed_offer,
      disabled =
        this.working || view.seat !== 0 || view.paused ? "disabled" : "";

    this.root.innerHTML = `<section class="cursed-reward"><nav class="cursed-reward-topbar" aria-label="Run tools"></nav><header><small>BOSS DEFEATED</small><h1>${!offer.picked ? "Choose a shadow relic" : offer.picked.length > 1 ? "Choose a third shadow relic" : "Choose a second shadow relic"}</h1><p>${view.seat !== 0 ? "Your teammate is choosing your shared relic." : offer.picked ? (view.run?.artifacts?.includes("bottomless_purse") ? "Bottomless Purse: choose 1 more, or skip it." : "Champion Trophy: choose 1 more, or skip it.") : "Choose 1 relic for your shared pool."}</p><p class="cursed-standing">${Number(view.run.lp || 0).toLocaleString()} LP · ${Number(view.run.gold || 0).toLocaleString()} coins</p></header><div class="cursed-options">${offer.options
      .map((key) => {
        const [name, , text] = this.content.artifacts[key];
        return `<article><h2>${esc(name)}</h2>${relicArtwork(relicImage(this.content.artifactInfo[key].art))}${cursedMarkup(key, text, this.content.artifactInfo[key]?.parts)}${fusionHint(this.content, key)}${button("Choose relic", "cursed-choose", `data-relic="${key}" ${disabled}`)}</article>`;
      })
      .join(
        "",
      )}</div><footer>${button("Reroll · Rerolls: " + offer.rerolls_left, "cursed-reroll", disabled || !offer.rerolls_left ? "disabled" : "")}${offer.picked ? button(offer.picked.length > 1 ? "Skip third relic" : "Skip second relic", "cursed-skip", disabled) : canSkipShadow(view.run, this.content) ? button("Skip shadow relic", "cursed-skip", disabled) : ""}</footer></section>`;
    // Which battle this is (Discord, Septarium, 2026-11-21): the same VICTORIES strip as the opponent and shop screens.
    mountRunProgress(this.root.querySelector(".cursed-reward"), view.run, {
      content: this.content,
      dialog: (title, html) => this.dialog(title, html),
    });
  }

  // Tells the host this player has seen a received trade.
  async acknowledgeTrade() {
    const trade = this.view?.trade;
    if (
      this.tradeAckPending ||
      trade?.status !== "received" ||
      trade.ack[this.view.seat]
    )
      return;

    this.tradeAckPending = true;

    try {
      await this.session.request("trade-ack", { id: trade.id });
      document.querySelector("#modal")?.close();
    } finally {
      this.tradeAckPending = false;
      this.render();
    }
  }

  // Each player's profile lives in the host's room while they play (wins, levels, sleeves); it reached the device only on
  // Exit, so closing the app after a run lost that run's progress (Discord, 2026-11-18: Twin-Headed Thunder Dragon sleeve
  // missing after Tag wins with two duelists). Now it is saved whenever it changes, compared by a few cheap counters.
  saveProfile(profile) {
    if (!profile || typeof this.backend !== "function") return;
    const key = JSON.stringify([
      profile.wins,
      profile.victories,
      profile.runs,
      profile.won_as,
      profile.character_levels,
      (profile.sleeves_earned || []).length,
      (profile.sleeve_marks || []).length,
      (profile.run_history || []).length,
      profile.fused_relics?.length,
    ]);
    if (this.savedProfileKey === undefined) {
      this.savedProfileKey = key;
      return;
    }
    if (key === this.savedProfileKey) return;
    this.savedProfileKey = key;
    Promise.resolve(this.backend("tag-profile", profile)).catch(() => {});
  }

  // The corner "ROOM ABCDE" badge waits for the game to start (streamers, Discord 2026-12-23: user, "only hide the
  // code until the game starts"): in the lobby the room code control keeps it behind dots.
  started() {
    return !!this.view && this.view.phase !== "lobby";
  }
  // The small room-code badge shown while in a room.
  updateRoomBadge() {
    const code = this.started() ? this.session?.code : "";
    if (!code) {
      this.roomBadge?.remove();
      this.roomBadge = null;
      document.body.classList.remove("room-code-shown");
      return;
    }

    if (!this.roomBadge) {
      this.roomBadge = document.createElement("div");
      this.roomBadge.className = "tag-room-code";
      document.body.append(this.roomBadge);
      document.body.classList.add("room-code-shown");
    }

    this.roomBadge.textContent = "ROOM " + code;
    this.roomBadge.setAttribute("aria-label", "Room code " + code);
  }

  // The finale setup screen: chooses how relics work in the final duel (none, draft, ...).
  renderFinale() {
    const view = this.view,
      finale = view.finale,
      disabled = this.working || view.paused || !this.session.connected;

    const modes = [
      ["none", "No relics", "Both players duel without relics."],
      [
        "draft",
        "Draft relics",
        "Player A picks first, then alternate until every shared relic is taken.",
      ],
      ["all", "All relics", "Both players receive every relic the team owned."],
    ];

    let body;

    if (finale.status === "resolving") {
      const labels = finale.mode_votes.map(
          (vote) => modes.find((mode) => mode[0] === vote)[1],
        ),
        winner = modes.find((mode) => mode[0] === finale.mode)[1];
      body = `<h1>Choosing duel rules</h1><div class="finale-mode-roll"><span>${esc(labels[0])}</span><span>${esc(labels[1])}</span><strong>${esc(winner)}</strong></div><p>Random pick between your two choices · 8,000 LP each</p>`;
      if (view.seat === 0 && !disabled && !this.finaleRollTimer)
        this.finaleRollTimer = setTimeout(async () => {
          try {
            if (this.alive && this.view?.finale?.status === "resolving")
              await this.session.request("finale-resolve");
          } catch (error) {
            this.error(error);
          } finally {
            this.finaleRollTimer = null;
          }
        }, FINALE_ROLL_MS);
    } else if (finale.status === "choosing")
      body = `<h1>Final duel rules</h1><p>8,000 LP each. Pick a mode. Different choices are settled by a random draw.</p><div class="finale-modes">${modes.map(([key, label, text]) => button(`<b>${label}</b><span>${text}</span><small>${finale.mode_votes?.[view.seat] === key ? "Your choice ✓ " : ""}${finale.mode_votes?.[1 - view.seat] === key ? "Opponent’s choice ✓" : ""}</small>`, "finale-mode", `data-mode="${key}" ${disabled ? "disabled" : ""}`)).join("")}</div>`;
    else {
      // A relic's tile in the final duel's relic draft.
      const relic = (key) => {
        const relic = this.content.artifacts[key];
        return `${relicArtwork(relicImage(this.content.artifactInfo[key].art))}<b>${esc(relic[0])}</b><span>${esc(relic[2])}</span>`;
      };
      body = `<h1>Draft your relics</h1><p>8,000 LP each · ${finale.turn === view.seat ? "Your pick" : "Opponent’s pick"} · ${finale.remaining.length} remaining</p><div class="finale-relics">${finale.remaining.map((i) => button(relic(finale.pool[i]), "finale-pick", `data-index="${i}" ${disabled || finale.turn !== view.seat ? "disabled" : ""}`)).join("")}</div><p>Your picks: ${finale.picks[view.seat].map((key) => esc(this.content.artifacts[key][0])).join(", ") || "None yet"}</p><p>Opponent’s picks: ${finale.picks[1 - view.seat].map((key) => esc(this.content.artifacts[key][0])).join(", ") || "None yet"}</p>`;
    }

    this.root.innerHTML = this.header(
      `<section class="tag-ending finale-setup">${body}</section>`,
    );
  }

  // This player's Main Deck count and whether it can duel: {count, minimum, legal, fixed}.
  deckSize() {
    const run = this.view.run,
      characterInfo = this.content.characters[run.character],
      fixed = fixedDeck(run, characterInfo),
      minimum = deckMinimum(run, characterInfo),
      count = mainDeckCount(run, (id) => this.cardById(id));
    return {
      count,
      minimum,
      fixed,
      legal:
        fixed || (count >= minimum && count <= deckMaximum(run, characterInfo)),
    };
  }
  // The final duel's deck step (tag-finale.js): Edit deck, and Ready when both decks may duel.
  // Counts down for the player who is not ready yet; both screens show it.
  updateFinaleClock() {
    this.finaleClock ??= new FinaleClock({
      show: (seconds) => {
        const label = this.root.querySelector("[data-finale-clock]");
        if (label) label.textContent = clockText(seconds);
      },
      timeUp: () =>
        this.finaleTimeUp(() =>
          this.session.request("finale-time-up", [...this.view.run.selected]),
        ),
      partnerLate: () =>
        this.finaleTimeUp(() => this.session.finishPartnerDeck()),
    });
    this.finaleClock.update(
      this.view,
      !!this.session?.connected && !this.view?.paused,
    );
  }
  // One request at a time. A failed one is sent again by the next tick, so it is not shown as an error.
  async finaleTimeUp(send) {
    if (this.working) return;
    this.working = true;
    try {
      await send();
    } catch (error) {
      console.warn("Final duel deck", error);
    } finally {
      this.working = false;
    }
  }
  renderFinaleDecks() {
    const disabled =
      this.working || this.view.paused || !this.session.connected;
    this.root.innerHTML = this.header(
      `<section class="tag-ending finale-setup">${finaleDecksMarkup(this.view, this.deckSize(), { button, disabled, seconds: this.finaleClock.left })}</section>`,
    );
  }

  // The portrait of one opponent on the draft and boss screens; an unknown one is the reveal button.
  opponentPortrait(opponent) {
    return encounterPortrait(this.content, this.view.run, opponent, {
      revealAttr: "data-id",
      disabled: this.view.paused || !this.session.connected,
      tag: true,
    });
  }

  // Chooses what to draw for the current phase of the view (lobby, draft, shop, trade, duel results ...).
  renderContent(skipTrade = false) {
    if (!this.view || this.view.phase === "lobby") {
      this.renderLobby();
      return;
    }

    const view = this.view,
      run = view.run,
      characterInfo = this.content.characters[run.character],
      waiting = view.paused || !this.session.connected;

    if (view.phase === "duel") return;

    if (!skipTrade && view.trade && view.trade.status !== "idle") {
      this.renderTrade();
      return;
    }

    // The final duel's deck step opens the same deck editor as the draft and the shop, drawn below.
    const inFinale = finaleDecksOpen(view),
      finaleEditor = inFinale && this.tab === "deck" && !characterInfo.copycat;
    if (["complete", "gameover"].includes(view.phase) && !finaleEditor) {
      const finale = view.finale || {},
        available = view.phase === "complete" && finale.status === "available",
        voted = finale.votes?.[view.seat];
      // After the final 1v1 the team can loop, like a solo run after the champion (user, 2026-11-12). Skipping the 1v1 ends the
      // run, and the offer says so up front (user, 2026-11-13).
      const loopable =
          view.phase === "complete" && finale.status === "finished",
        loopVoted = !!view.loopVotes?.[view.seat],
        loopOther = teammates(view).some((seat) => view.loopVotes?.[seat]);
      const loopOffer = loopable
        ? `<div class="tag-finale-offer tag-loop-offer"><h2>Start loop ${(view.loop || 0) + 2}?</h2><p>Keep your decks, relics and coins and face nine new duels. ${isLargeTeam(view) ? "All players must agree." : "Both players must agree."}</p><p>${loopVoted ? "You are ready. Waiting for your partner…" : loopOther ? "Your partner wants to keep going!" : "Or exit to end the run here."}</p><div>${button(loopVoted ? "Cancel readiness" : "Start next loop", "loop-vote", `class="primary" ${this.working || waiting ? "disabled" : ""}`)}</div></div>`
        : "";

      if (finaleInSetup(view) && !inFinale) {
        this.renderFinale();
        return;
      }
      if (inFinale) {
        this.renderFinaleDecks();
        return;
      }

      const skipped =
        view.phase === "complete" && finale.status === "skipped"
          ? '<p class="tag-loop-key">The final 1v1 was skipped, so the run ends here.</p>'
          : "";
      const result =
        finale.status === "finished" && !isLargeTeam(view)
          ? `<h2>${finale.winner === null ? "Final duel: Draw" : finale.winner === view.seat ? "You won the final duel" : "Your opponent won the final duel"}</h2><p>Your shared campaign victory is saved.</p>`
          : "";

      this.root.innerHTML = this.header(
        `<section class="tag-ending"><h1>${view.phase === "complete" ? "Run complete" : "Run ended"}</h1><div class="tag-run-card-slot"></div>${result}${skipped}${available ? `<div class="tag-finale-offer"><h2>One last duel?</h2><p>Face each other in an optional 1v1 with your final decks and 8,000 LP each. Both players must agree, then choose how relics work.</p><p class="tag-loop-key">Play it to unlock the next loop.</p><p>${voted ? "You are ready. Waiting for your opponent…" : finale.votes?.[1 - view.seat] ? "Your opponent wants to duel!" : "Win or lose, your campaign is complete."}</p><div>${button(voted ? "Cancel readiness" : "Play final 1v1", "finale-vote", `class="primary" ${this.working || waiting ? "disabled" : ""}`)}${button("Skip — end the run", "finale-skip", this.working || waiting ? "disabled" : "")}</div></div>` : ""}${loopOffer}${button("Exit", "exit")}</section>`,
      );
      this.endCard(run);
      return;
    }

    // The deck editor opens over the shop too, and its arrow leads back there (user, 2026-11-08).
    const inShop = view.phase === "shop";

    // Dueling Engine views its fixed deck here read-only (Discord 2026-11-29, Eriko); Copycat mirrors its teammate's deck.
    if (inShop) {
      if (run.cursed_offer) {
        this.cursed();
        return;
      }
      if (this.tab !== "deck" || characterInfo.copycat) {
        this.shop();
        return;
      }
    }

    if (characterInfo.copycat) this.tab = "opponents";

    const locked = deckLocked(view),
      { count: mainCount, legal: validSize, fixed } = this.deckSize();

    const lockedCount = view.ready.filter(Boolean).length;

    // Both players see one opponent list. The swords lock a player in at once; the teammate's pick is marked and closed.
    // With three or four players every teammate's picks are closed, in their owners' colors.
    const largeTeam = isLargeTeam(view),
      takenBy = new Map(
        teammates(view)
          .filter((seat) => view.ready[seat])
          .map((seat) => [view.opponents[seat], seat]),
      ),
      partner = this.content.characters[view.characters?.[1 - view.seat]],
      partnerName = esc(partner?.name || "Your teammate"),
      mine = locked ? view.opponents[view.seat] : null,
      theirs = view.ready[1 - view.seat] ? view.opponents[1 - view.seat] : null,
      boss = (run.round + 1) % 3 === 0,
      minimum = deckMinimum(run, this.content.characters[run.character]);

    const ready =
      this.tab === "deck"
        ? `<button class="tag-choose-opponent deck-count-arrow" data-tag="opponents" ${!validSize && !inShop && !inFinale ? "disabled" : ""} aria-label="${mainCount}/${minimum}+ main deck cards — ${inShop ? "Back to shop" : inFinale ? "Back" : "Next duel"}"><span><span class="tag-next-label"><strong>${mainCount}/${minimum}+</strong></span></span></button>`
        : `<footer class="tag-lock-in">${chatSlot("portrait")}${characterInfo.copycat ? "" : button(fixed ? "View deck" : "Edit deck", "deck", 'class="tag-edit-deck"')}<span role="status" aria-live="polite">${lockedCount}/${view.ready.length} players locked in</span>${mine !== null ? button("Unlock", "unready", `class="primary" ${waiting || this.working ? "disabled" : ""}`) : ""}<small>${waiting ? "Waiting for connection to your teammate." : !validSize && mine === null ? `${mainCount} main cards; you need ${minimum}–60. Edit your deck first.` : mine !== null && largeTeam ? "Editing your deck unlocks your pick." : mine !== null ? (theirs !== null ? "Both players are locked in." : `Locked in · waiting for ${partnerName}. Editing your deck unlocks your pick.`) : `Press ${swordsIcon("inline-swords")} on ${boss ? "a boss" : "an opponent"} to lock in your deck and pick.`}</small></footer>`;

    const tools = `<span>${esc(characterInfo.name)} · ${run.lp.toLocaleString()} LP</span>`;

    const lookup = (id) => this.cardById(id),
      main = mainCount;

    // ★ in the search window keeps this player's cards marked Yes (user, 2026-11-20).
    searchMarks("tag-deck", () => this.view?.run);
    // The teammate's cards outside their deck follow this player's own while cards can be traded; `collection` holds both.
    const shared = sharedCollection(view, this.partnerRequests),
      collection = shared?.run || run,
      requested = new Set(shared?.requested),
      offered = (i) => !shared?.inTheirDeck.has(i),
      partnerTile = (i) =>
        deckCardMarkup(
          partnerCardMarkup({
            id: collection.pool[i],
            index: i,
            name: lookup(collection.pool[i])?.name,
            image: this.image(collection.pool[i]),
            requested: requested.has(i),
          }),
          lookup(collection.pool[i]),
          collection,
          i,
          this.content.artifactInfo,
        );
    // Shared with Draft Duels (deck-editor-view.js); the order holds still while cards are tapped.
    const order = deckOrder(this, {
        pool: collection.pool,
        selected: run.selected,
        lookup,
        run: collection,
        info: this.content.artifactInfo,
        searchKey: "tag-deck",
      }).filter(offered),
      inDeck = new Set(run.selected),
      name = (i) => lookup(run.pool[i])?.name || "";

    // Pool card i as a deck editor tile (selected and golden-card marks).
    const ownTile = (i) =>
        markTile(
          deckCardMarkup(
            `<button class="cardbtn ${run.selected.includes(i) ? "selected" : ""} ${[...(run.golden_cards || []), run.golden_card].includes(run.pool[i]) ? "golden-card" : ""}" data-tag="card" data-index="${i}" data-id="${run.pool[i]}"><img src="${this.image(run.pool[i])}" draggable="false"><span>${esc(name(i))}</span>${[...(run.golden_cards || []), run.golden_card].includes(run.pool[i]) ? '<span class="golden-sleeve-mark" title="Golden Sleeve">★</span>' : ""}</button>`,
            lookup(run.pool[i]),
            run,
            i,
            this.content.artifactInfo,
          ),
          run,
          run.pool[i],
        ),
      cardMarkup = (i) => (i < run.pool.length ? ownTile(i) : partnerTile(i)),
      cards = deckCardsArea(this, order, run.selected, cardMarkup, {
        run: collection,
        attr: "data-index",
        extra: 'data-tag="card"',
        requested: shared?.requested,
        partner: PARTNER_STACK,
        locked: !!fixed,
        limit: run.artifacts?.includes("broken_limiter")
          ? null
          : run.artifacts?.includes("cursed_singleton_pact")
            ? 1
            : 3,
      });

    const bossCost = bossRerollPrice(run),
      known = (i) =>
        boss || hasSpyglass(run) || (run.revealed_opponents || []).includes(i);
    const opponents = (inFinale ? [] : run.routes)
      .map((i) => {
        const opponent = this.content.characters[i],
          reward = run.route_rewards[i],
          pack = this.content.packs.find(
            (candidate) => candidate.id === reward?.pack,
          ),
          taken = takenBy.has(i),
          picked = mine === i,
          owner = picked ? view.seat : takenBy.get(i),
          name = known(i) ? esc(opponent?.name || "opponent") : "this opponent";
        const badges = !(picked || taken)
          ? ""
          : largeTeam
            ? `<div class="tag-pick-badges">${seatBadge(this.content, view, owner)}</div>`
            : `<div class="tag-pick-badges">${picked ? '<span class="tag-pick you">You · locked in</span>' : ""}${taken ? `<span class="tag-pick partner"><img src="assets/${esc(partner?.sprite || "")}" alt="">${partnerName} · locked in</span>` : ""}</div>`;
        // Either player rerolls either boss, one at a time, while nobody is locked in on it.
        const reroll = boss
          ? `<button class="tag-boss-reroll" data-tag="boss-reroll" data-id="${i}" ${waiting || this.working || picked || taken || run.gold < bossCost ? "disabled" : ""} aria-label="Reroll ${name} for ${bossCost} coins"><span class="boss-reroll-label"><span aria-hidden="true">↻</span> REROLL</span><span class="boss-reroll-price"><img src="assets/ui/coins.png" alt="Coins"><strong>${bossCost}</strong></span></button>`
          : "";
        const swords = `<button class="primary tag-swords ${picked ? "locked" : ""}" data-tag="lock-opponent" data-id="${i}" aria-pressed="${picked}" aria-label="${picked ? "Unlock " + name : taken ? partnerName + " is locked in on " + name : "Lock in " + name}" ${waiting || this.working || taken ? "disabled" : ""}>${swordsIcon("start-swords")}<span class="start-label">${picked ? "Locked in ✓" : taken ? "Teammate’s pick" : "Lock in"}</span></button>`;
        return `<section data-encounter="${i}" class="opponent tag-opponent ${picked ? "selected" : ""} ${taken ? "teammate-pick" : ""}${largeTeam && badges ? ` picked-by-${owner + 1}` : ""}">${this.opponentPortrait(i)}${badges}<small>${run.challenge_level >= 1 ? "Challenge LVL " + run.challenge_level + (largeTeam ? ` · ${(4000 * view.characters.length + 800 * run.round).toLocaleString("en-US")} LP` : " · 8,000 LP") : run.round === 0 ? (largeTeam ? `Practice duel · ${(1500 * view.characters.length).toLocaleString("en-US")} LP` : "Practice duel · 3,000 LP") : "Duel " + (run.round + 1)}</small><div class="reward shop-category${reward?.relic ? " has-relic-chip" : ""}"${shopCategoryAttrs(reward)}><img class="boost-icon" src="${rewardIcon(reward?.key)}" alt=""><span>SHOP BOOST<br><b>${esc(reward?.label || "")}</b>${shopCategoryHint(reward)}</span>${routeRelicChip(this.content, reward)}</div>${pack ? `<div class="reward"><img data-tag="pack" data-pack="${pack.id}" src="assets/packs/${pack.id}.jpg" alt="${esc(pack.name)}"><span>GUARANTEED PACK<br>${esc(pack.name)}${isFavouritePack(pack.id) ? ' <span class="pack-fav-mark" title="Favourite pack" aria-label="Favourite pack">★</span>' : ""}${packStarMark(this.content.packs, run, pack.id)}</span></div>` : ""}${curseIcons(this.content, run.route_curses?.[i] || [], true)}${known(i) ? button("View deck", "peek-deck", `data-id="${i}"`) : ""}${reroll}${swords}</section>`;
      })
      .join("");
    // Every opponent pick shows the team's coins, not only the boss pick: Reveal costs coins (Discord 2026-11-29, Nori).
    const coins = `<span class="tag-coins" aria-label="${coinLabel(run.gold)} coins"><img src="assets/ui/coins.png" alt=""><b>${coinLabel(run.gold)}</b></span>`;
    const pickLine = largeTeam
      ? teamPickLine(this.content, view, boss)
      : mine !== null && theirs !== null
        ? "Both players are locked in"
        : mine !== null
          ? `Locked in · waiting for ${partnerName}`
          : theirs !== null
            ? `${partnerName} is locked in on ${known(theirs) ? esc(this.content.characters[theirs]?.name || "an opponent") : "an opponent"} · pick another`
            : boss
              ? "Both bosses are on both screens · each player locks in one"
              : "Choose your next opponent";

    const body =
      this.tab === "deck" && characterInfo.copycat
        ? `<section class="tag-hidden-deck"><img src="assets/card-back.jpg" alt="Hidden deck"><h2>${characterInfo.copycat ? "Copy of opponent's deck" : "Chosen reward deck"}</h2></section>${bountyBanner(run)}`
        : this.tab === "deck"
          ? `<div class="scroll draft-scroll tag-deck-scroll"><div class="draft-summary"><div><p class="draft-count">${main} / ${deckMinimum(run, this.content.characters[run.character])}+ minimum main ${deckKindsMarkup(
              run.selected
                .map((i) => lookup(run.pool[i]))
                .filter((c) => c && !isExtraDeckCard(c))
                .map((c) => Number(c.data.type)),
            )} · ${extraDeckMarkup(run.selected.filter((i) => isExtraDeckCard(lookup(run.pool[i]))).length)}${/* The default copy limit is not stated (user, Dec 15) */ run.artifacts.includes("broken_limiter") ? " · No copy limit (Broken Limiter)." : ""}${/* 50K survey, Dec 10: Attribute/Type counts as in solo */ deckTraitsLine(run.selected.map((i) => lookup(run.pool[i])).filter((card) => card && !isExtraDeckCard(card)))}</p><p class="draft-inspect-help">${fixed ? "Fixed deck is read-only." : !locked ? "" : inFinale ? "You are ready · tapping a card cancels it" : "Locked in · tapping a card unlocks your pick"}${inFinale ? ` ${clockMarkup(this.finaleClock.left)}` : ""}</p></div>${ready}</div>${bountyBanner(run)}${deckToolbar(this, { searchKey: "tag-deck", sorts: TAG_DECK_SORTS, idPrefix: "tag", action: (label, name, attrs) => button(label, name, attrs) })}${cards}</div>`
          : `<div class="tag-pick-bar">${boss ? "<h2>Boss Duel</h2>" : ""}${coins}<div class="tag-draft-controls" role="status" aria-live="polite">${pickLine}</div></div><div class="routes tag-routes">${opponents}</div>`;

    // The shop's deck editor trades too (user, 2026-11-23; AngelSad on Discord looked for it there on 2026-11-22).
    const tradeVote =
      this.tab === "deck" &&
      !inFinale &&
      run.round > 0 &&
      view.trade?.available !== false
        ? button(
            view.trade?.status === "received"
              ? "Cards received"
              : `Trade ${view.trade?.votes.filter(Boolean).length || 0}/2${view.trade?.votes[view.seat] ? " ✓" : ""}${requestCountMarkup(view.trade)}`,
            view.trade?.status === "received" ? "trade-receipt" : "trade-vote",
            `class="tag-trade-vote" ${waiting || this.working ? "disabled" : ""}`,
          )
        : "";
    const tradeTool =
      (inShop
        ? button("Back to shop", "shop-back", 'class="tag-back-shop"')
        : "") + tradeVote;

    // The deck tab's arrow sits in the editor, beside the filter rows (pinned with the header: user, Dec 19).
    this.root.innerHTML = this.header(
      body + (this.tab === "deck" && !characterInfo.copycat ? "" : ready),
      tools +
        tradeTool +
        (this.tab === "deck" && !fixed && !this.isCollector
          ? button(
              `<svg class="navigation-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${floppyIcon}</svg>`,
              "deck-slots",
              'class="navigation-icon-button" aria-label="Saved decks" title="Saved decks"',
            )
          : "") +
        (this.tab === "deck"
          ? button(
              relicEyeIcon,
              "relics",
              'class="navigation-icon-button" aria-label="Relics" title="Relics"',
            )
          : ""),
      "tag-offline-draft" +
        (boss && this.tab !== "deck" ? " boss" : "") +
        (largeTeam ? " tag-trio" : "") +
        (view.characters?.length > 3 ? " tag-four" : ""),
    );
    if (this.tab !== "deck") {
      const page = this.root.querySelector(".tag-page");
      mountRunProgress(page, run, {
        content: this.content,
        dialog: (title, html) => this.dialog(title, html),
      });
      // The victories strip shares its row with the coins where the screen is wide enough (_29-languages.scss).
      page
        .querySelector(".tag-pick-bar")
        ?.prepend(page.querySelector(".run-strip"));
    }

    // Both bosses spin together; after a reroll only the new boss spins.
    if (boss && this.tab !== "deck" && !inShop) {
      const key = JSON.stringify([run.round, run.routes]);
      if (this.bossRevealKey !== key) {
        const seen =
            this.bossSeen?.round === run.round ? this.bossSeen.routes : [],
          fresh = run.routes.filter((i) => !seen.includes(i));
        this.bossRevealKey = key;
        this.bossSeen = { round: run.round, routes: [...run.routes] };
        playEncounterReveal({
          content: this.content,
          run: run,
          voice: bossNameVoice,
          opponents: fresh.length ? fresh : run.routes,
          ...(this.spinOff() ? { reduced: true } : {}),
          sound: this.sound,
          tickSound: this.tickSound,
          stopTick: this.stopTick,
          active: () => this.alive && this.view?.phase === "draft",
        }).catch((error) => this.error(error));
      }
    }

    if (this.tab === "deck")
      deckReadyFeedback(
        this.root,
        main,
        deckMinimum(run, this.content.characters[run.character]),
        this,
      );

    wireDeckToolbar(this.root, this, {
      searchKey: "tag-deck",
      cards: () => collection.pool.filter((_, i) => offered(i)).map(lookup),
      idPrefix: "tag",
      render: () => this.render(),
    });
  }

  // Reopening Tag after a reload or app restart goes straight back into a run in progress, with the same seat token and
  // character, so nobody has to type the room code again (2026-11-03). Leaving a room deletes its token, which ends this.
  // The Host window (tag-host.js): Challenge level, who can join, room name and save slot (Tag save slots: user,
  // 2026-11-29). An empty slot starts a new run; a run in the chosen slot goes on in a new room, where whoever joins
  // plays Player 2, or is overwritten. Drawn again after every choice; the chosen button keeps the focus.
  showHostWindow() {
    const markup = tagHostMarkup({
        profile: this.profile,
        character: this.character,
        content: this.content,
        chosen: this.chosenLevel(),
        host: this.host,
      }),
      open = document.querySelector("#modal[open] .tag-host-window"),
      focused = document.activeElement?.dataset?.choice;
    if (!open) {
      this.dialog("Host a room", markup);
      return;
    }
    open.outerHTML = markup;
    if (focused)
      document
        .querySelector(
          `.tag-host-window [data-choice="${CSS.escape(focused)}"]`,
        )
        ?.focus({ preventScroll: true });
  }
  chosenLevel() {
    return { easy: this.easy, mode: this.mode, level: this.level };
  }
  // The Challenge level buttons of the Quick Match window: matching goes by them (quick-match.js choices()).
  quickLevelRow() {
    return tagLevelRow({
      profile: this.profile,
      character: this.character,
      content: this.content,
      chosen: this.chosenLevel(),
    });
  }
  // Easy (user, 2026-11-25) and a mod's mode are run options, not levels: only a level is remembered for the duelist.
  async chooseLevel(value) {
    if (value === levelChoiceOf(this.chosenLevel())) return;
    Object.assign(this, choiceToLevel(value));
    const searching = document.querySelector("#modal[open] .tag-level-row");
    if (this.quick?.active && searching) {
      searching.outerHTML = this.quickLevelRow();
      document
        .querySelector(`#modal [data-choice="${CSS.escape("level:" + value)}"]`)
        ?.focus({ preventScroll: true });
      this.quick.searchAgain();
    } else this.showHostWindow();
    if (this.easy || this.mode) return;
    const { character, level } = this;
    await this.backend("remember-level", { character, level });
    (this.profile.character_last_levels ??= {})[character] = level;
  }
  // Quick Match (user, 2026-12-10): a matched run goes in the first empty slot; with all three full, the player picks
  // the one to overwrite before searching (used only if they end up hosting).
  quickSlotsWindow(slots) {
    // One save slot button: its duelists, level and loop, or "Empty".
    const card = (slot) => {
      const run = slot.run,
        duelists = run
          ? run.characters.map((i) => this.content.characters[i])
          : [];
      const detail = run
        ? `${duelists.map((duelist) => esc(duelist?.name || "?")).join(" & ")}<br>${run.easy ? "Easy" : "Level " + (run.challenge_level ?? 0)}<br>Loop ${(run.loop || 0) + 1} · Duel ${Math.min(9, (run.round || 0) + 1)}/9<br>${Number(run.lp || 0).toLocaleString()} LP<br><small>Last played: ${esc(lastPlayed(run.last_played_at))}</small>`
        : "Empty";
      return `<button class="save-slot tag-save-slot" data-tag="quick-slot" data-slot="${slot.slot}"><span class="slot-number">Slot ${slot.slot}</span><span class="slot-portrait">${duelists.map((duelist) => (duelist ? `<img src="assets/${duelist.sprite}" alt="${esc(duelist.name)}">` : "")).join("")}</span><span class="slot-detail">${detail}</span><b class="slot-action">Overwrite</b></button>`;
    };
    this.dialog(
      "Quick Match",
      `<p>All three Tag save slots are full. Choose the one to overwrite if you end up hosting.</p><div class="save-slot-grid">${slots.map(card).join("")}</div>`,
    );
  }
  // Quick Match driver (quick-match.js). The host makes a private room with the queue's settings (Easy, or the lower LVL)
  // in the chosen save slot; the others join with the code. A room nobody reached is left like the lobby's Back.
  startQuickMatch(slot) {
    this.quick?.cancel();
    this.quick = new QuickMatch({
      mode: "tag",
      attr: "data-tag",
      dialog: (title, html) => this.dialog(title, html),
      choices: () => this.quickLevelRow(),
      endpoint: () => this.endpoint(),
      ticket: () => ({
        id: deviceQueueId(),
        name: this.content.characters[this.character]?.name || "",
        character: this.character,
        level: this.level,
        easy: !!this.easy,
        mode: this.mode || "",
        version: roomVersion(replayVersion),
      }),
      nameOf: (player) =>
        this.content.characters[player.character]?.name || player.name || "",
      portrait: (player) => {
        const characterInfo = this.content.characters[player.character];
        return characterInfo
          ? `<img src="assets/${esc(characterInfo.sprite)}" alt="">`
          : "";
      },
      host: async (settings) => {
        this.easy = !!settings.easy;
        this.mode = settings.mode || "";
        if (Number.isInteger(settings.level)) this.level = settings.level;
        this.hostSlot = slot;
        this.resumeSlot = this.resumeRun = null;
        this.quickHosting = true;
        try {
          await this.action("host", { dataset: {} });
        } finally {
          this.quickHosting = false;
        }
        const code = this.session?.code || this.session?.peer?.code;
        if (!code) throw Error("The room could not be opened. Try again.");
        return code;
      },
      join: async (code) => {
        this.joinCode = code;
        this.quickJoining = true;
        try {
          await this.action("join-room", { dataset: {} });
        } finally {
          this.quickJoining = false;
        }
        if (!this.session)
          throw Error("The room could not be joined. Try again.");
      },
      arrived: () => !!this.view && !!this.session?.connected,
      // A joiner is linked once the host is live in the room (dead rooms, Dec 10).
      hostHere: () => !!this.view && !!this.session?.connected,
      abandon: async () => {
        if (this.session && !this.view)
          await this.action("back", { dataset: {} });
        forgetRoom();
      },
    });
    this.quick.start();
  }
  // On start: reopens the saved room if it had begun and is under 24 hours old.
  async autoRejoin() {
    const room = savedRoom();
    if (!room?.started || this.session || Date.now() - room.at > ROOM_MEMORY)
      return;
    let endpoint;
    try {
      endpoint = await this.endpoint();
    } catch {
      return;
    }
    if (
      !localStorage.getItem(endpoint.replace(/\/$/, "") + ":tag:" + room.code)
    ) {
      forgetRoom();
      return;
    }
    if (!this.profile.unlocked.includes(room.character)) return;
    // No more automatic reconnect (user, 2026-11-30; Discord GallowedCorsair: after both players left mid-run, every Tag tap
    // went straight to "waiting for host" and no new run could start). The player is asked instead.
    const name = this.content.characters[room.character]?.name || "";
    this.dialog(
      "Rejoin your Tag run?",
      `<p>You left this Tag room before the run was over. Rejoin it, or leave it and start something new?</p><p class="tag-rejoin-room"><b>${esc(room.code)}${name ? " · " + esc(name) : ""}</b></p><div class="tag-slot-choice">${button("Leave it", "forget-saved-room")}${button("Rejoin", "rejoin-saved-room", 'class="primary"')}</div>`,
    );
  }
  // Rejoins the room remembered in 'tag-active-room' with the same character and settings.
  async rejoinSavedRoom() {
    const room = savedRoom();
    if (!room || this.session) return;
    this.character = room.character;
    this.variants[room.character] = room.variant || 0;
    this.level = room.level;
    this.easy = !!room.easy;
    this.mode = room.mode || "";
    this.hostSlot = room.slot ?? null;
    this.resumeSlot = room.resumeSlot ?? null;
    this.resumeRun = room.resumeRun ?? null;
    this.quickRoom = !!room.quick;
    this.status = "Rejoining your Tag run…";
    this.render();
    try {
      await this.action("rejoin", { code: room.code, dataset: {} });
    } catch (error) {
      this.status = "";
      if (
        [400, 404, 410].includes(error.status) ||
        /room|seat/i.test(error.message)
      )
        forgetRoom();
      this.error(error);
    }
  }

  // Open listed rooms for the Join screen (room-list.js). Only the list is redrawn, so typing a code is never interrupted.
  // Tag redraws inside its page, which drops the animated background: ask vector-backgrounds.js to choose it again (the
  // Join screen shows the spell circle).
  sceneChanged() {
    document.dispatchEvent(new Event("duel-background-change"));
  }
  // Refreshes only the room list markup.
  redrawRooms() {
    const list = this.root.querySelector(".room-list");
    if (list && this.roomBrowser)
      list.outerHTML = this.roomBrowser.markup(this.content, "data-tag");
  }
  // Fetches the open rooms from the rooms Worker (POST /v2/list) and schedules the next refresh.
  async loadRooms() {
    if (this.roomsLoading) return;
    this.roomsLoading = true;
    clearTimeout(this.roomsTimer);
    try {
      const endpoint = (await this.endpoint()).replace(/\/$/, ""),
        response = await fetch(endpoint + "/v2/list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version: roomVersion(replayVersion),
            watch: true,
          }),
          signal: AbortSignal.timeout(ROOM_LIST_TIMEOUT_MS),
        }),
        data = await response.json();
      if (!response.ok) throw Error(data.error || "Room list unavailable.");
      (this.roomBrowser ??= new RoomBrowser()).update(
        Array.isArray(data.rooms) ? data.rooms : [],
      );
    } catch (error) {
      (this.roomBrowser ??= new RoomBrowser()).update(
        error instanceof Error ? error : Error(String(error)),
      );
    } finally {
      this.roomsLoading = false;
    }
    if (this.screen !== "join" || this.session) return;
    this.redrawRooms();
    this.roomsTimer = afterListRefresh(() => {
      if (this.screen === "join" && !this.session && this.root.isConnected)
        this.loadRooms();
    });
  }
  // The rooms server address from multiplayer-config.json (read fresh each time).
  async endpoint() {
    let config = {};
    try {
      const response = await fetch("./multiplayer-config.json", {
        cache: "no-store",
      });
      if (response.ok) config = await response.json();
    } catch {}

    // A release-wide address is configured once, never entered by each player.

    const configured =
      config.signalingUrl || localStorage.getItem("tag-endpoint");

    if (configured) {
      const url = new URL(configured);
      if (
        url.protocol === "https:" ||
        (new URLSearchParams(location.search).has("tagtest") &&
          ["localhost", "127.0.0.1"].includes(url.hostname))
      )
        return url.href;
    }

    if (new URLSearchParams(location.search).has("tagtest"))
      return "http://127.0.0.1:8765";

    throw Error(
      "Online rooms are not available in this build yet. The room service needs to be configured.",
    );
  }

  // The loadout the player picked, or 0 when it is locked or not valid for that character.
  chosenVariant() {
    const base = this.content.characters[this.character],
      variant = this.variants[this.character] || 0;
    return variant === 1 && base?.alternate?.randomized
      ? 0
      : loadoutUnlocked(this.profile, this.character, variant, base)
        ? variant
        : 0;
  }
  // A character portrait tile for the lobby.
  portrait(id, label = "") {
    const characterInfo = this.content.characters[id];
    return `<div class="tag-player-portrait" style="background-image:url('assets/${characterInfo.background || "character-backgrounds/" + id + ".jpg"}')"><img src="assets/${esc(characterInfo.sprite)}" alt="${esc(characterInfo.name)}"><strong>${esc(characterInfo.name)}</strong>${label ? `<small>${esc(label)}</small>` : ""}</div>`;
  }

  // The lobby: character choice, Host/Join, then the waiting room once a session exists.
  renderLobby() {
    if (this.session) {
      const joined = !!this.view && this.session.connected,
        seat = this.session.seat ?? this.session.peer.seat ?? 0,
        resuming =
          seat === 0 && this.session.resumeSlot ? this.resumeRun : null,
        characters = this.view?.characters || [
          seat === 0 ? (resuming?.characters?.[0] ?? this.character) : null,
          seat === 1 ? this.character : null,
        ];

      const slots = [0, 1]
        .map((i) =>
          characters[i] != null && (i === seat || joined)
            ? this.portrait(characters[i], i === 0 ? "Host" : "Player 2")
            : `<div class="tag-player-portrait tag-empty"><span>Waiting for player ${i + 1}…</span></div>`,
        )
        .join("");
      const size = this.session.peer?.players,
        team =
          this.session.crew &&
          teamLobby({
            content: this.content,
            crew: this.session.crew.shared,
            size,
            seat,
            character: this.character,
            resuming,
          });

      this.root.innerHTML = this.header(
        `<section class="tag-room"><div class="tag-room-heading"><div><small>ROOM CODE</small>${roomCodeControl(this.session.code || this.session.peer?.code, this.started())}</div><h2>${team ? `${team.count} / ${size}` : `${joined ? 2 : 1} / 2`} players</h2></div>${team?.seats ?? `<div class="tag-room-players">${slots}</div>`}${team && resuming && !this.view ? `<p>Resuming the run in save slot ${this.session.resumeSlot}. ${size > 3 ? "The first player to join plays Player 2, then Player 3 and Player 4." : "The first player to join plays Player 2, the next one Player 3."}</p>` : resuming && !this.view ? `<p>Resuming the run in save slot ${this.session.resumeSlot}. Whoever joins plays Player 2${resuming.characters?.[1] != null ? ` (${esc(this.content.characters[resuming.characters[1]]?.name || "")})` : ""}.</p>` : seat === 0 ? button("Start run", "start", joined && !this.working ? "" : "disabled") : "<p>Waiting for the host to start…</p>"}</section>`,
      );
      return;
    }

    if (this.screen === "join") {
      const keyboard = this.desktop
        ? `<div class="tag-code-keyboard" role="group" aria-label="Room code keyboard">${["23456789", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row) => `<div class="tag-key-row">${[...row].map((key) => button(key, "code-key", `data-key="${key}" aria-label="Type ${key}" ${this.working ? "disabled" : ""}`)).join("")}</div>`).join("")}<div class="tag-key-row">${button("Backspace", "code-delete", this.working ? "disabled" : "")}${button("Clear", "code-clear", this.working ? "disabled" : "")}</div></div>`
        : "";

      this.root.innerHTML = this.header(
        `<section class="tag-join-screen ${this.desktop ? "tag-join-desktop" : ""}"><h2>Join a room</h2>${(this.roomBrowser ??= new RoomBrowser()).markup(this.content, "data-tag")}<label for="tag-code">Enter room code</label>${codeField(
          {
            id: "tag-code",
            value: this.joinCode,
            attrs: this.desktop ? 'readonly inputmode="none"' : "",
            note: this.correctingCode() ? esc(this.status) : "",
          },
        )}${keyboard}<div>${button("Back", "back")}${button(this.working ? "Joining…" : "Join", "join-room", `${CODE_JOIN} ${this.working ? "disabled" : ""}`)}${button("Spectate", "watch-room", `${CODE_WATCH} ${this.working ? "disabled" : ""}`)}</div></section>`,
      );
      const input = this.root.querySelector("#tag-code");
      input.addEventListener("input", () => {
        this.joinCode = cleanCode(input.value);
      });
      if (this.status && this.correctingCode()) focusCodeField(this.root);
      return;
    }

    const base = this.content.characters[this.character],
      unlocked = alternateUnlocked(this.profile, this.character),
      variant = this.chosenVariant(),
      characterInfo = loadoutCharacter(base, variant),
      packs =
        characterInfo.copycat ||
        characterInfo.engine_deck ||
        characterInfo.random_packs
          ? []
          : characterInfo.starting_packs || [
              characterInfo.pack,
              characterInfo.pack,
              characterInfo.pack,
              characterInfo.pack,
            ];

    const relic = characterInfo.starting_relic,
      info = this.content.artifactInfo[relic],
      relicName =
        relic === "none"
          ? "No relic"
          : relic === "random"
            ? "Random relic"
            : relic === "random_archetype" || relic === "random_pack_archetype"
              ? "Random archetype relic"
              : this.content.artifacts[relic]?.[0] || "",
      relicText =
        relic === "none"
          ? "The Dueling Engine starts with no relic."
          : relic === "random"
            ? "A different relic is rolled for each new run."
            : relic === "random_archetype"
              ? "Start with a random relic that adds cards from an archetype to shop stock."
              : relic === "random_pack_archetype"
                ? "Start with 4 copies of one random character pack and a relic for an archetype in that pack."
                : this.content.artifacts[relic]?.[2] || "";

    const packArt = packs.length
      ? packs
          .map(
            (id, index) =>
              `<img data-tag="pack" data-pack="${id}" src="assets/packs/${id}.jpg" style="--n:${index}" alt="Starting pack">`,
          )
          .join("")
      : `<img src="assets/card-back.jpg" style="--n:1"><span>${characterInfo.copycat ? "Borrowed deck" : characterInfo.engine_deck ? "Victory deck choices" : "4 random packs"}</span>`;

    this.root.innerHTML = this.header(
      `<div class="char-layout"><div class="roster tag-character-grid${this.content.playable.length > 36 ? " roster-many" : ""}" style="--roster-rows:${Math.min(6, Math.ceil(this.content.playable.length / 6))}">${this.content.playable
        .map((i) => {
          const duelist = this.content.characters[i];
          return `<button class="portrait ${i === this.character ? "selected" : ""} ${(this.profile.character_levels?.[i] ?? -1) >= 5 ? "golden-complete" : ""} ${this.profile.unlocked.includes(i) ? "" : "locked"}" data-tag="character" data-id="${i}" data-completed-level="${this.profile.character_levels?.[i] ?? -1}" data-unlocked-level="${Math.min(6, (this.profile.character_levels?.[i] ?? -1) + 1)}" aria-label="${esc(duelist.name)}" ${this.profile.unlocked.includes(i) ? "" : "disabled"}><img src="assets/${duelist.sprite}"><span>${esc(duelist.name)}</span></button>`;
        })
        .join(
          "",
        )}</div><div class="duelist-selection"><aside class="char-details"><div class="duelist-hero" style="background-image:url('assets/${characterInfo.background || `character-backgrounds/${this.character}.jpg`}')"><img src="assets/${characterInfo.sprite}"><h2>${esc(characterInfo.name)}</h2></div>${loadoutSelector({ profile: this.profile, character: this.character, base, variant, esc, attr: (variantIndex) => `data-tag="variant" data-id="${variantIndex}"`, skip: (loadout) => loadout.alternate && base.alternate?.randomized })}<h3 class="loadout-heading">${characterInfo.copycat ? "BORROWED DECK" : characterInfo.engine_deck ? "VICTORY DECK CHOICES" : "GUARANTEED CARDS"}</h3><div class="duelist-loadout"><div class="draft-pack-fan">${packArt}</div><div class="signature-cards${(characterInfo.cards || []).length > 4 ? " two-rows" : ""}" style="--sig-cols:${Math.ceil((characterInfo.cards || []).length / 2)}">${(
        characterInfo.cards || []
      )
        .map((name) => {
          const id = this.content.cards.find((card) => card.name === name)?.id;
          return `<button data-tag="inspect" data-id="${id}" aria-label="Inspect ${esc(name)}"><img src="${this.image(id)}"></button>`;
        })
        .join(
          "",
        )}</div></div><div class="starting-relic"><div class="starting-relic-art">${info ? relicArtwork(relicImage(info.art)) : relic === "none" ? "" : '<img class="random-relic" src="assets/card-back.jpg">'}</div><div><h3>${esc(relicName)}</h3><p>${esc(relicText)}</p></div></div></aside><div class="tag-connect-buttons">${button(this.working ? "Creating…" : "Host", "host-pick", `class="start-run" ${this.working ? "disabled" : ""}`)}${button("Join", "join", `class="start-run" ${this.working ? "disabled" : ""}`)}${button("Quick Match", "quick", `class="start-run quick-match-button" ${this.working ? "disabled" : ""}`)}</div></div></div>`,
      this.session ? "" : randomCharacterButton('data-tag="random-character"'),
      "character-select-page tag-offline-select",
    );
  }

  // The solo shop's layout, badges, effects and shopkeeper, with Tag's rules: shared gold and stock, one cart per player
  // that both can see, and Buy, Reroll and Next duel happen only once both players lock in the same choice (2026-11-08).
  shop() {
    const view = this.view,
      run = view.run,
      seat = view.seat,
      canAct = this.session.connected && !view.paused,
      characterInfo = this.content.characters[run.character],
      fixed = characterInfo.copycat || characterInfo.engine_deck;

    announceShopUltra(
      fixed
        ? { ...run, shop: run.shop.filter((item) => item.kind === "artifact") }
        : run,
      this.content.cards,
    );

    const shopping = view.shopping || {
        carts: [[], []],
        locks: [null, null],
        choosing: [false, false],
      },
      largeTeam = isLargeTeam(view),
      cartOwner = new Map(
        teammates(view).flatMap((other) =>
          (shopping.carts?.[other] || []).map((i) => [i, other]),
        ),
      ),
      partnerCart = new Set(cartOwner.keys()),
      myLock = shopping.locks?.[seat] ?? null,
      theirLock = shopping.locks?.[1 - seat] ?? null;
    // Banish requests waiting for an answer (2026-12-10): index -> the seat that asked. Those relics can't be picked.
    const asked = new Map(
      (shopping.banishes || [])
        .filter(
          (banish) =>
            run.shop[banish.index]?.id === banish.id &&
            !run.shop[banish.index].sold,
        )
        // A request this player already agreed to waits for the third player, like their own.
        .map((banish) => [
          banish.index,
          banish.agreed?.includes(seat) ? seat : banish.seat,
        ]),
    );

    for (const i of this.selection)
      if (
        !run.shop[i] ||
        run.shop[i].sold ||
        (fixed && run.shop[i].kind !== "artifact") ||
        partnerCart.has(i) ||
        asked.has(i)
      )
        this.selection.delete(i);

    const price = (i) => run.shop[i]?.price || 0,
      total = [...this.selection, ...partnerCart].reduce(
        (sum, i) => sum + price(i),
        0,
      ),
      coins = '<img src="assets/ui/coins.png" alt="Gold">',
      reroll = shopRerollPrice(run);
    const owned = new Map();
    for (const id of run.pool || []) owned.set(id, (owned.get(id) || 0) + 1);
    const copyLimit = run.artifacts?.includes("broken_limiter") ? 0 : 3;
    const partner = this.content.characters[view.characters[1 - seat]],
      partnerName = esc(partner?.name || "Your teammate"),
      partnerArt = `<img src="assets/${esc(partner?.sprite || "")}" alt="">`;

    // One shop item's tile (card, relic, deck or pack): sold, too expensive, in this player's cart, or the
    // partner's pick.
    const product = (item, i) => {
      const name =
          item.kind === "single"
            ? this.cardById(item.id)?.name
            : item.kind === "artifact"
              ? this.content.artifacts[item.id][0]
              : item.kind === "deck"
                ? item.name
                : item.id === RANDOM_PACK.id
                  ? RANDOM_PACK.name
                  : this.content.packs.find(
                      (candidate) => candidate.id === item.id,
                    )?.name,
        theirs = partnerCart.has(i),
        owner = this.selection.has(i) ? seat : cartOwner.get(i),
        picker =
          largeTeam && owner !== undefined
            ? esc(playerName(this.content, view.characters, owner))
            : partnerName,
        badge =
          largeTeam && owner !== undefined
            ? seatBadge(this.content, view, owner)
            : theirs
              ? `<span class="tag-cart-badge" title="${partnerName} picked this">${partnerArt}</span>`
              : "";

      const art =
        item.kind === "single"
          ? this.image(item.id)
          : item.kind === "artifact"
            ? relicImage(this.content.artifactInfo[item.id].art)
            : item.kind === "deck"
              ? `assets/decks/${item.art}.jpg`
              : `assets/packs/${item.id}.jpg`;

      return `<div class="shop-product ${item.sold ? "sold" : ""} ${!item.sold && item.price > run.gold ? "fx-cant-afford" : ""} ${this.selection.has(i) ? "chosen" : ""} ${theirs ? "teammate-pick" : ""} ${largeTeam && owner !== undefined ? `picked-by-${owner + 1}` : ""} ${isShopUltra(item, this.content.cards) ? "shop-ultra" : ""}${item.kind === "pack" && isFavouritePack(item.id) ? " favourite-pack" : ""}${item.kind === "deck" ? " shop-deck" : ""}${relicLockClass(run, item)}${this.banishArmed?.index === i && this.banishArmed.id === item.id && item.kind === "artifact" && !item.sold && !asked.has(i) ? " banish-armed" : ""}${asked.has(i) ? " banish-asked" : ""}">${item.kind === "pack" ? packStar(item.id, name, "shop-pack-fav") : ""}<div class="product-art" data-shop-item="${i}">${relicLockButton(run, item, i, 'data-tag="relic-lock"')}${asked.has(i) ? relicBanishRequest(i, asked.get(i) === seat, `<span>${relicBanishPrice(run)}</span><img class="price-coin" src="assets/ui/coins.png" alt="gold">`, run.gold >= relicBanishPrice(run), largeTeam ? seatBadge(this.content, view, asked.get(i)) : partnerArt) : relicBanishButton(item, i, this.banishArmed?.index === i && this.banishArmed.id === item.id, `<span>${relicBanishPrice(run)}</span><img class="price-coin" src="assets/ui/coins.png" alt="gold">`, run.gold >= relicBanishPrice(run), "data-tag", "Ask to banish")}${item.kind === "artifact" ? relicArtwork(art, `data-tag="item" data-index="${i}"`) : `<img data-tag="item" data-index="${i}" src="${art}" alt="${esc(name)}">`}<span class="price-badge">${item.sold ? "SOLD" : `<span>${item.price}</span><img class="price-coin" src="assets/ui/coins.png" alt="gold">`}</span>${item.kind === "single" && owned.get(item.id) ? ownedBadge(owned.get(item.id), copyLimit) : ""}${badge}<button class="purchase-check" role="checkbox" aria-checked="${this.selection.has(i)}" aria-label="${theirs ? picker + " picked " + esc(name) : "Select " + esc(name)}" data-tag="select" data-index="${i}" ${!canAct || item.sold || theirs || asked.has(i) || (fixed && item.kind !== "artifact") ? "disabled" : ""}><span class="purchase-tick" aria-hidden="true"></span></button></div>${item.kind === "artifact" ? `<small>${esc(name)}</small>` : ""}</div>`;
    };

    // A lock-in button: pressing it again cancels. Locked, it greys out and says who it waits for.
    // The Next duel arrow is clipped to a triangle, so its state shows in the header and as an hourglass, not as a note.
    const lock = (
      intent,
      className,
      inner,
      label,
      blocked = false,
      note = true,
    ) => {
      const active = myLock === intent,
        ready = teammates(view).some(
          (other) => shopping.locks?.[other] === intent,
        ),
        pressed = largeTeam
          ? lockPips(view, intent)
          : `<small class="tag-lock-note">${active ? "Waiting…" : "1/2 ✓"}</small>`;
      return `<button class="${className} tag-lock ${active ? "tag-locked" : ""} ${ready ? "tag-partner-locked" : ""}" data-tag="shop-lock" data-intent="${intent}" aria-pressed="${active}" aria-label="${active ? "Cancel: " + label + (largeTeam ? "" : ", waiting for " + partnerName) : label + (ready && !largeTeam ? ", " + partnerName + " is ready" : "")}" ${!canAct || this.working || (blocked && !active) ? "disabled" : ""}>${inner}${(note || largeTeam) && (active || ready) ? pressed : ""}</button>`;
    };

    const singles = run.shop
      .map((item, i) => ({ x: item, i }))
      .filter(({ x: item }) => item.kind === "single");
    // LVL -1 has no relics, so a stock is empty only when neither player can buy cards (Blue, Discord Dec 27: the
    // Dueling Engine's player could not agree to a reroll for their teammate).
    const partnerFixed = teammates(view).every((other) => {
        const mate = this.content.characters[view.characters[other]];
        return mate?.copycat || mate?.engine_deck;
      }),
      nothingToReroll = fixed && partnerFixed && run.challenge_level === -1;
    const rerollButton = (className) =>
      lock(
        "reroll",
        className,
        `<b>REROLL</b><span>${coins}<strong>${reroll}</strong></span>`,
        `Reroll entire shop for ${reroll} coins`,
        run.gold < reroll || nothingToReroll,
      );
    const buyButton = lock(
      "buy",
      "primary shop-buy",
      `<b>BUY</b><span>${coins}<strong>${total}</strong></span>`,
      largeTeam
        ? `Buy all players' picks for ${total} coins`
        : `Buy both players' picks for ${total} coins`,
      !(this.selection.size || partnerCart.size) || total > run.gold,
    );
    const nextButton = lock(
      "next",
      "shop-next",
      myLock === "next"
        ? hourglassIcon("shop-next-swords")
        : swordsIcon("shop-next-swords"),
      "Next duel",
      !!shopping.choosing?.[seat],
      false,
    );
    // Who the shop waits for sits in the header, where the solo shop shows only LP. Lock-ins only: a general teammate
    // status line was turned down (2026-11-03), and the item badges already show who picked what.
    const wants = {
        buy: "is ready to buy",
        reroll: "wants to reroll",
        next: "is ready for the next duel",
      },
      press = { buy: "Buy", reroll: "Reroll", next: "Next duel" };
    const theirAsk = [...asked].find(([, who]) => who !== seat)?.[0],
      askName =
        theirAsk === undefined
          ? ""
          : esc(
              this.content.artifacts[run.shop[theirAsk].id]?.[0] || "a relic",
            );
    const doing =
      myLock && theirLock !== myLock
        ? `Waiting for ${partnerName} to press ${press[myLock]}`
        : theirLock
          ? `${partnerName} ${wants[theirLock]}`
          : theirAsk !== undefined
            ? `${partnerName} asks to banish ${askName}`
            : shopping.choosing?.[1 - seat]
              ? `${partnerName} is making a relic choice`
              : "Shopping together";
    // Small screens show a short form, so the chip leaves the Edit deck button uncovered.
    const short =
      myLock && theirLock !== myLock
        ? "Waiting"
        : theirLock
          ? press[theirLock] + " ✓"
          : theirAsk !== undefined
            ? "Banish?"
            : shopping.choosing?.[1 - seat]
              ? "Choosing"
              : "Together";
    const line = largeTeam && teamShopLine(this.content, view);
    if (line && theirAsk !== undefined && !line.yours && !myLock) {
      const asker = playerName(
        this.content,
        view.characters,
        asked.get(theirAsk),
      );
      Object.assign(line, {
        long: `${esc(asker)} asks to banish ${askName}`,
        short: "Banish?",
        yours: true,
      });
    }
    const turn = line
      ? `<span class="tag-shop-turn ${line.yours ? "your-turn" : "teammate-turn"}" role="status" aria-live="polite" title="Buy, Reroll and Next duel happen when all players press them"><b class="tag-turn-long">${line.long}</b><b class="tag-turn-short" aria-hidden="true">${line.short}</b></span>`
      : `<span class="tag-shop-turn ${(theirLock && theirLock !== myLock) || (!theirLock && !myLock && theirAsk !== undefined) ? "your-turn" : "teammate-turn"}" role="status" aria-live="polite" title="Buy, Reroll and Next duel happen when both players press them">${partnerArt}<b class="tag-turn-long">${doing}</b><b class="tag-turn-short" aria-hidden="true">${short}</b></span>`;
    const split = largeTeam
      ? coinSplit(
          view,
          view.characters.map((_, player) =>
            (player === seat
              ? [...this.selection]
              : shopping.carts[player]
            ).reduce((sum, i) => sum + price(i), 0),
          ),
        )
      : "";
    this.root.innerHTML = this.header(
      `<div class="shop-layout">${
        fixed
          ? ""
          : `<div class="shop-stock"><h3>${esc((run.shop_general ?? run.shop_rerolls > 0) ? "General stock" : run.shop_reward?.label || "Featured stock")}</h3><div class="shelf singles-featured">${singles
              .slice(0, 5)
              .map(({ x: item, i }) => product(item, i))
              .join(
                "",
              )}</div><h3 class="general-stock-heading">General stock</h3><div class="shelf singles-general" style="--single-columns:${Math.max(1, singles.length - 5)}">${singles
              .slice(5)
              .map(({ x: item, i }) => product(item, i))
              .join(
                "",
              )}</div><h3>Booster packs${favouritesInStock(run.shop.filter((item) => item.kind === "pack" && !item.sold && isFavouritePack(item.id)).length)}${favouritesClear()}</h3><div class="packs" style="--pack-columns:${run.shop.filter((item) => ["pack", "deck"].includes(item.kind)).length}">${favouritesFirst(
              run.shop
                .map((item, i) => ({ x: item, i }))
                .filter(({ x: item }) => ["pack", "deck"].includes(item.kind)),
              ({ x: item }) => (item.kind === "pack" ? item.id : ""),
            )
              .map(({ x: item, i }) => product(item, i))
              .join("")}</div></div>`
      }<aside><div class="shop-counter"><button class="keeper secret-shopkeeper" data-tag="poke" aria-label="Shopkeeper"><img src="assets/shopkeeper.png" alt="Shopkeeper"><span class="keeper-hit" data-tag="poke" aria-hidden="true"></span></button><div class="shop-balance" aria-label="${coinLabel(run.gold)} gold"><img src="assets/ui/coins.png" alt=""><strong>${coinLabel(run.gold)}</strong></div>${split}${buyButton}${rerollButton("shop-reroll-counter")}${fixedDeck(run, characterInfo) ? button("View deck", characterInfo.copycat ? "view-deck" : "deck", 'class="shop-edit-deck"') : button("Edit deck", "deck", 'class="shop-edit-deck"')}${nextButton}</div>${run.challenge_level === -1 ? "" : `<h3>Relics${fixed ? " — relics only" : ""}</h3><div class="relics">${run.shop.map((item, i) => (item.kind === "artifact" ? product(item, i) : "")).join("")}</div>`}<div class="shop-reference-buttons">${chatSlot("landscape")}${button("Coin scorecard", "scorecard")}${button("Relics", "relics")}${rerollButton("shop-reroll-landscape")}</div></aside></div>`,
      turn +
        `<span class="shop-header-lp">${run.lp.toLocaleString()} LP</span>`,
      "shop shop-compact tag-shop" +
        (largeTeam ? " tag-trio" : "") +
        (fixed ? " relic-only-shop" : "") +
        (fixed && !characterInfo.copycat ? " deck-editing-shop" : "") +
        (run.challenge_level === -1 ? " relicless-shop" : ""),
    );
    mountRunProgress(
      this.root.querySelector(".tag-page"),
      run,
      {
        content: this.content,
        dialog: (title, html) => this.dialog(title, html),
      },
      { shop: true },
    );
    polishShop(
      this.root,
      "tag:" + this.session?.code + ":" + run.started_at,
      run.gold,
    );
    requestAnimationFrame(() => {
      keeperTalk.placeHitArea(this.root.querySelector(".secret-shopkeeper"));
      keeperTalk.place();
    });
    // He greets each shop visit once the duel's card reward is done, like in solo play.
    const visit = [
      this.session?.code,
      run.started_at,
      run.loop,
      run.round,
    ].join(":");
    if (visit !== this.shopVisit && !run.reward_slots?.pending) {
      this.shopVisit = visit;
      keeperTalk.say("welcome");
    }
  }

  // A cart travels to the host a moment after the last tap, so a burst of taps costs one message.
  queueCart() {
    this.cartDirty = true;
    this.cartEdit = (this.cartEdit || 0) + 1;
    clearTimeout(this.cartTimer);
    this.cartTimer = setTimeout(
      () => this.flushCart().catch((error) => this.error(error)),
      CART_DELAY_MS,
    );
  }
  // Sends the ticked shop items to the host ('shop-cart') unless a newer edit happened meanwhile.
  async flushCart() {
    clearTimeout(this.cartTimer);
    this.cartTimer = null;
    if (!this.cartDirty || this.view?.phase !== "shop") return;
    const edit = this.cartEdit;
    try {
      await this.session.request("shop-cart", { items: [...this.selection] });
    } catch (error) {
      if (edit === this.cartEdit) {
        this.cartDirty = false;
        this.selection = new Set(
          this.view?.shopping?.carts?.[this.view.seat] || [],
        );
        this.render();
      }
      throw error;
    }
    if (edit === this.cartEdit) this.cartDirty = false;
  }
  // Deck edits made from the shop reach the host when the player goes back to the shop.
  async flushShopDeck() {
    const shopDeck = this.shopDeck;
    if (
      !shopDeck ||
      shopDeck.sent ||
      this.view?.phase !== "shop" ||
      shopDeck.code !== this.session?.code
    )
      return;
    shopDeck.sent = true;
    try {
      await this.session.request("deck", [...shopDeck.selected]);
    } catch (error) {
      shopDeck.sent = false;
      throw error;
    }
  }
  // Sends this player's edited deck to the host. The teammate sees which cards are left outside it (partner-cards.js), and
  // a trade renumbers the deck the host knows.
  async shareDeck() {
    clearTimeout(this.deckTimer);
    const view = this.view;
    if (view?.phase === "shop") return this.flushShopDeck();
    if (
      view?.phase !== "draft" ||
      view.trade?.status !== "idle" ||
      !view.trade.partner ||
      deckLocked(view) ||
      !this.localDraft ||
      JSON.stringify(this.localDraft.selected) === this.hostDeck
    )
      return;
    await this.session.request("deck", [...this.localDraft.selected]);
  }
  // The same a moment after the last edit. Nothing is lost when it fails: going back to the shop, starting a trade and the
  // lock-in all send the deck again.
  shareDeckSoon() {
    clearTimeout(this.deckTimer);
    this.deckTimer = setTimeout(
      () => this.shareDeck().catch(() => {}),
      SHARE_DECK_MS,
    );
  }
  // The deck editor changed the deck: it is kept on this device (the shop's edit here, the opponent screen's as a local
  // draft) and sent to the host a moment later, or at once when this player waits for a trade.
  editDeck(selected) {
    const view = this.view;
    view.run.selected = selected;
    if (view.phase === "shop") {
      this.shopDeck = {
        code: this.session.code,
        round: view.run.round,
        selected: [...selected],
        sent: false,
      };
    } else this.saveDraft();
    if (view.trade?.votes?.[view.seat])
      this.shareDeck().catch((error) => this.error(error));
    else this.shareDeckSoon();
  }
  // A purchase or reroll runs when the second player locks in, so both screens play it from the view.
  async playShopEvent(event, previous) {
    const view = this.view,
      seat = view.seat,
      shop = view.run.shop;
    if (event.kind === "reroll") {
      this.selection.clear();
      if (!juice.reroll(this.root, previous)) playRerollSound();
      keeperTalk.say("reroll");
      return;
    }
    if (event.kind !== "buy") return;
    const boughtIndexes = (event.items || []).flat();
    purchaseCoins();
    requestAnimationFrame(() =>
      juice.buy(
        boughtIndexes.map((i) =>
          this.root
            .querySelector(`[data-shop-item="${i}"]`)
            ?.closest(".shop-product"),
        ),
        this.root.querySelector(".shop-balance"),
        boughtIndexes.map((i) => shop[i]?.price || 0),
      ),
    );
    const items = (event.items?.[seat] || []).map((i) => ({
      ...shop[i],
      ultra: isShopUltra(shop[i], this.content.cards),
    }));
    await this.packQueue;
    await this.onGoldenCards();
    if (!this.alive) return;
    if (items.length) keeperTalk.say(keeperTalk.purchaseLine(items));
  }

  // Owned relics as in the solo Relics window; on your shop turn each one can be sold for half its price.
  relicsDialog() {
    const view = this.view,
      run = view.run,
      sell = view.phase === "shop" && this.session.connected && !view.paused,
      cursed = new Set(run.cursed_artifacts || []),
      ids = [...new Set(run.artifacts || [])];
    const copies = (id) => run.artifacts.filter((key) => key === id).length;
    const curses =
      view.phase !== "duel" && run.challenge_level >= 6
        ? permanentCurseEntries(this.content, run.persistent_curses, (key) =>
            curseDescription(this.content, key, run.challenge_level),
          )
        : [];
    this.dialog(
      "Run relics",
      relicLedger(this.content, ids, {
        intro:
          "Shared run relics · Effects apply when their listed conditions are met.",
        counts: copies,
        curses,
        level: run.challenge_level ?? 0,
        teamSize: run.tag_players,
        cards: (id) => {
          const [name, price = 0] = this.content.artifacts[id] || [id],
            coins = Math.floor(price / 2);
          return relicCard(this.content, id, {
            count: copies(id),
            action:
              sell && !cursed.has(id)
                ? `<button class="sell-owned-relic" data-tag="sell-relic" data-relic="${esc(id)}" aria-label="Sell ${esc(name)} for ${coins} coins">Sell · ${coins} coins</button>`
                : "",
          });
        },
      }),
    );
  }

  // The card trade screen between the two players.
  renderTrade() {
    const view = this.view,
      trade = view.trade,
      run = view.run,
      waiting = !this.session.connected || view.paused;

    if (this.tradeId !== trade.id) {
      this.tradeId = trade.id;
      this.tradeSelection = new Set(trade.selected || []);
      this.tradeFilter = "All";
      this.tradeSide = "mine";
      this.tradeRequests = new Set(trade.requested || []);
      clearSearch(TRADE_SEARCH);
    }

    const sent = trade.sent[view.seat],
      received = trade.status === "received";

    if (received) {
      this.tab = "deck";
      this.renderContent(true);
      const tradeButton = this.root.querySelector('[data-tag="trade-vote"]');
      if (tradeButton) {
        tradeButton.textContent = trade.ack[view.seat]
          ? "Waiting for teammate"
          : "Cards received";
        tradeButton.dataset.tag = "trade-receipt";
      }
      if (this.receivedTradeId !== trade.id) {
        this.receivedTradeId = trade.id;
        this.dialog(
          "Cards received",
          `<div class="cardgrid">${trade.received.map((id) => `<button class="cardbtn" data-tag="inspect" data-id="${id}"><img src="${this.image(id)}"><span>${esc(this.cardById(id)?.name || id)}</span></button>`).join("") || "<p>No cards received.</p>"}</div>${button("Back to deck", "trade-ack", `class="primary" ${waiting ? "disabled" : ""}`)}`,
        );
        document
          .querySelector("#modal")
          ?.addEventListener(
            "close",
            () => this.acknowledgeTrade().catch((e) => this.error(e)),
            { once: true },
          );
      }
      return;
    }

    // Teammate's cards (Nemu on Discord, user 2026-11-20): while both pick, their collection and deck show read-only and a tap
    // requests a copy. Requests are only a wish list; each player still picks what to send. The copies in the teammate's deck
    // can be looked at, not requested (CaptDarkMatter on Discord, 2026-12-31).
    const partner = !received && trade.partner,
      theirs = partner && this.tradeSide === "theirs",
      partnerSent = trade.sent[1 - view.seat],
      asked = new Set(trade.requestedMine || []),
      partnerDeck = new Set(partner?.deck || []),
      partnerMods = new Set(Object.keys(partner?.card_mods || {}).map(Number));
    const rows = received
      ? trade.received.map((id, i) => ({ id, i }))
      : (theirs ? partner.pool : run.pool).map((id, i) => ({ id, i }));

    const lookup = (id) => this.cardById(id);

    const filters = theirs
      ? [
          ["All", "All"],
          ["Monster", "Monster"],
          ["Spell", "Spell"],
          ["Trap", "Trap"],
          ["Deck", "In their deck"],
          ["Requested", "Requested"],
        ]
      : [
          ["All", "All"],
          ["Monster", "Monster"],
          ["Spell", "Spell"],
          ["Trap", "Trap"],
          ...(partner ? [["Requested", "Requested"]] : []),
          ["Selected", "Selected"],
        ];
    if (!filters.some(([filterKey]) => filterKey === this.tradeFilter))
      this.tradeFilter = "All";
    const searched = (id) =>
      !searches[TRADE_SEARCH] || matchesSearch(lookup(id), TRADE_SEARCH);
    const filtered = rows.filter(
      ({ id, i }) =>
        searched(id) &&
        (this.tradeFilter === "Selected"
          ? this.tradeSelection.has(i)
          : this.tradeFilter === "Requested"
            ? theirs
              ? this.tradeRequests.has(i)
              : asked.has(i)
            : this.tradeFilter === "Deck"
              ? partnerDeck.has(i)
              : this.tradeFilter === "All" ||
                lookup(id)?.data.type &
                  ({ Monster: 1, Spell: 2, Trap: 4 }[this.tradeFilter] || 0)),
    );
    const requested = '<small class="trade-requested">Requested</small>';
    // A trade tile: the partner's cards can be requested, this player's own are offered (or inspected once received).
    const tile = ({ id, i }) =>
      theirs
        ? `<button class="cardbtn ${this.tradeRequests.has(i) ? "selected" : ""}" data-tag="${partnerDeck.has(i) ? "inspect" : "trade-request"}" data-id="${id}" data-index="${i}" ${!partnerDeck.has(i) && (partnerSent || waiting) ? "disabled" : ""}><img draggable="false" loading="lazy" src="${this.image(id)}"><span>${esc(lookup(id)?.name || id)}</span>${partnerDeck.has(i) ? "<small>In their deck</small>" : ""}${partnerMods.has(i) ? "<small>Modified copy</small>" : ""}${this.tradeRequests.has(i) ? requested : ""}</button>`
        : `<button class="cardbtn ${!received && this.tradeSelection.has(i) ? "selected" : ""}" data-tag="${received ? "inspect" : "trade-card"}" data-id="${id}" data-index="${i}" ${!received && sent ? "disabled" : ""}><img draggable="false" loading="lazy" src="${this.image(id)}"><span>${esc(lookup(id)?.name || id)}</span>${!received && run.selected.includes(i) ? "<small>In your deck</small>" : ""}${!received && run.card_mods?.[i] ? "<small>Modified copy</small>" : ""}${!received && asked.has(i) ? requested : ""}</button>`;

    const controls = received
      ? button(
          trade.ack[view.seat] ? "Waiting for teammate" : "Back to shop",
          "trade-ack",
          `class="primary trade-send" ${waiting || trade.ack[view.seat] ? "disabled" : ""}`,
        )
      : button(
          "Cancel",
          "trade-cancel",
          `class="trade-cancel" ${waiting ? "disabled" : ""}`,
        ) +
        button(
          sent ? "Sent — waiting for teammate" : "Send",
          "trade-send",
          `class="primary trade-send" ${waiting || sent ? "disabled" : ""}`,
        );

    this.root.innerHTML = this.header(
      `<div class="trade-heading"><h1>${received ? "Cards received" : "Trade cards"}</h1><p>${received ? `${trade.received.length} cards received from your teammate. Added to your collection; edit your deck to use them.` : theirs ? (partnerSent ? "Your teammate has already sent their cards." : "Tap to request · Hold to inspect") : sent ? "Your offer is locked. Cards transfer when your teammate presses Send." : "Tap copies to select · Hold to inspect · Sending zero cards is allowed."}</p><b>${received ? "Exchange complete" : trade.sent.filter(Boolean).length + "/2 players sent"}</b></div>${
        partner
          ? `<div class="draft-tabs trade-sides">${[
              ["mine", "Your cards"],
              ["theirs", "Teammate’s cards"],
            ]
              .map(([side, label]) =>
                button(
                  label,
                  "trade-side",
                  `data-side="${side}" class="${(theirs ? "theirs" : "mine") === side ? "active" : ""}"`,
                ),
              )
              .join("")}</div>`
          : ""
      }${!received ? `<div class="draft-tabs">${filters.map(([filterKey, label]) => button(label, "trade-filter", `data-filter="${filterKey}" class="${this.tradeFilter === filterKey ? "active" : ""}"`)).join("")}${deckSearchButtons(TRADE_SEARCH, false)}</div>` : ""}<div class="scroll draft-scroll tag-deck-scroll"><div class="trade-cards cardgrid">${(received ? rows : filtered).map(tile).join("") || "<p>No cards " + (received ? "received." : "match this filter.") + "</p>"}</div></div><footer class="tag-lock-in"><span>${received ? "Cards belong to you now" : theirs ? this.tradeRequests.size + " cards requested" : this.tradeSelection.size + " cards selected to send"}</span>${controls}${waiting ? "<small>Waiting for connection. Your trade is saved.</small>" : ""}</footer>`,
      "",
      "tag-trade",
    );
    this.wireTradeSearch(rows.map(({ id }) => lookup(id)).filter(Boolean));
  }

  // The trade screen's search button opens the shared search window over the cards on this side; × clears it.
  wireTradeSearch(cards) {
    const search = this.root.querySelector(
      `[data-effect-search="${TRADE_SEARCH}"]`,
    );
    if (search)
      search.onclick = () =>
        openSearch(TRADE_SEARCH, cards, () => this.render());
    const clear = this.root.querySelector(
      `[data-effect-search-clear="${TRADE_SEARCH}"]`,
    );
    if (clear)
      clear.onclick = () => {
        clearSearch(TRADE_SEARCH);
        this.render();
      };
  }

  // All [data-tag] button actions (a very long switch; the action name is the data-tag value).
  async action(action, el) {
    // Discord Dec 11 (Iceberg): a lost Tag run's card swaps its cause of defeat for this player's final deck.
    if (action === "run-card-deck") {
      if (this.runCard) void toggleRunCardDeck(this.runCard.box);
      return;
    }
    // No await before copying: Safari only allows the clipboard write inside the tap.
    if (action === "copy-run-card" || action === "save-run-card") {
      const card = this.runCard,
        status = card?.box.querySelector(".run-card-status");
      if (!card) return;
      (action === "save-run-card" ? saveRunCard : copyRunCard)(
        card.box.querySelector(".run-card-canvas"),
        runCardName(card.run, this.content),
      )
        .then((message) => {
          if (status) status.textContent = message;
        })
        .catch((e) => {
          if (status)
            status.textContent = e.message || "Could not copy the image.";
        });
      return;
    }

    if (action === "poke") {
      keeperTalk.say("poke");
      return;
    }
    // Relic banish (2026-11-24): the cross arms it on this screen only; the confirm sends {index,id} so a shop the teammate
    // just changed never banishes a different relic.
    if (action === "relic-banish-arm") {
      const i = Number(el.dataset.index),
        item = this.view?.run?.shop?.[i];
      this.banishArmed =
        this.banishArmed?.index === i || !item
          ? null
          : { index: i, id: item.id };
      this.render();
      return;
    }
    // Since 2026-12-10 the first relic-banish only asks the teammate; theirs on an asked relic agrees and banishes it.
    // relic-banish-cancel withdraws one's own request or declines the teammate's.
    if (action === "relic-banish" || action === "relic-banish-cancel") {
      const view = this.view,
        i = Number(el.dataset.index),
        item = view?.run?.shop?.[i];
      this.banishArmed = null;
      if (
        view?.paused ||
        !this.session?.connected ||
        view?.phase !== "shop" ||
        this.relicLocking ||
        !item
      ) {
        this.render();
        return;
      }
      this.relicLocking = true;
      try {
        const result = await this.session.request(action, {
          index: i,
          id: item.id,
        });
        playUISound(
          result?.banished || action === "relic-banish-cancel"
            ? "window-close"
            : "shop-select",
        );
      } catch (error) {
        this.error(error);
      } finally {
        this.relicLocking = false;
        this.render();
      }
      return;
    }
    if (action === "relic-lock") {
      const view = this.view;
      if (
        view?.paused ||
        !this.session?.connected ||
        view?.phase !== "shop" ||
        this.relicLocking
      )
        return;
      this.relicLocking = true;
      try {
        await this.session.request("relic-lock", Number(el.dataset.index));
      } catch (error) {
        this.error(error);
      } finally {
        this.relicLocking = false;
      }
      return;
    }
    if (action === "rejoin-saved-room" || action === "forget-saved-room") {
      document.querySelector("#modal")?.close();
      if (action === "forget-saved-room") {
        forgetRoom();
        this.render();
        return;
      }
      await this.rejoinSavedRoom();
      return;
    }
    if (action === "curse-info") {
      this.dialog(
        this.content.curses[el.dataset.curse]?.[0] || "Curse",
        curseInfoMarkup(
          this.content,
          el.dataset.curse,
          this.view?.run?.challenge_level,
          +el.dataset.count || 1,
        ),
      );
      return;
    }

    if (
      this.working &&
      ![
        "item",
        "pack",
        "relics",
        "scorecard",
        "return-title",
        "exit",
        "confirm-exit",
        "cancel-exit",
      ].includes(action)
    )
      return;

    if (action === "return-title") action = "exit";

    const id = Number(el.dataset.id),
      index = Number(el.dataset.index);

    if (["code-key", "code-delete", "code-clear"].includes(action)) {
      if (!this.desktop || this.screen !== "join" || this.session) return;

      if (action === "code-clear") this.joinCode = "";
      else if (action === "code-delete")
        this.joinCode = this.joinCode.slice(0, -1);
      else if (
        /^[A-Z2-9]$/.test(el.dataset.key) &&
        this.joinCode.length < CODE_LENGTH
      )
        this.joinCode += el.dataset.key;

      const input = this.root.querySelector("#tag-code");
      if (input) {
        input.value = this.joinCode;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }

      return;
    }

    if (action === "trade-ack") return this.acknowledgeTrade();

    if (action === "trade-cancel") {
      this.working = true;
      try {
        await this.session.request("trade-cancel", { id: this.view.trade.id });
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (action === "trade-vote" || action === "trade-send") {
      this.working = true;
      try {
        const trade = this.view.trade;
        const value = { id: trade.id };
        if (action === "trade-vote") {
          value.ready = !trade.votes[this.view.seat];
          if (value.ready) await this.shareDeck();
        }
        if (action === "trade-send") value.cards = [...this.tradeSelection];
        await this.session.request(action, value);
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (action === "trade-receipt") {
      this.receivedTradeId = null;
      this.renderTrade();
      return;
    }

    if (action === "trade-side") {
      this.tradeSide = el.dataset.side;
      this.render();
      const area = tradeScroller(this.root);
      if (area) area.scrollTop = 0;
      return;
    }
    if (action === "trade-request") {
      const trade = this.view.trade;
      if (trade.sent[1 - this.view.seat]) return;
      if (this.tradeRequests.has(index)) this.tradeRequests.delete(index);
      else this.tradeRequests.add(index);
      this.render();
      this.session
        .request("trade-request", {
          id: trade.id,
          cards: [...this.tradeRequests],
        })
        .catch((error) => {
          this.tradeRequests = new Set(this.view?.trade?.requested || []);
          this.error(error);
          this.render();
        });
      return;
    }
    if (action === "trade-filter") {
      this.tradeFilter = el.dataset.filter;
      this.render();
      const area = tradeScroller(this.root);
      if (area) area.scrollTop = 0;
      return;
    }

    if (action === "trade-card") {
      if (this.view.trade.sent[this.view.seat]) return;
      if (this.tradeSelection.has(index)) this.tradeSelection.delete(index);
      else this.tradeSelection.add(index);
      this.render();
      return;
    }

    // A lost run (or one that ended by skipping the final 1v1) has nothing left to play, so its Exit leaves at once: the
    // confirmation's "Keep playing" only closed itself there and left the team on the ending (MonkehestMan, Discord 2026-11-25).
    const runOver =
      this.view?.phase === "gameover" ||
      (this.view?.phase === "complete" &&
        this.view.finale?.status === "skipped");
    if (action === "exit" && this.session && !runOver) {
      this.dialog(
        "Exit tag duels?",
        `<p>Leave this room and end your connection to your teammate?</p>${button("Keep playing", "cancel-exit")}${button("Exit room", "confirm-exit")}`,
      );
      return;
    }

    if (action === "cancel-exit") {
      document.querySelector("#modal")?.close();
      return;
    }

    if (action === "confirm-exit") document.querySelector("#modal")?.close();

    // Exit always reaches the menu, even if leaving the room fails. After the teammate left, the room is also dropped
    // from auto-rejoin, which used to pull the guest back into it on every visit (Discord, Nov 15).
    // Exit room forgets the room, so opening Tag never drops the player back into it (Discord 2026-11-29: the host left
    // during connection trouble and every Tag tap rejoined that dead room). The host's run stays in its save slot.
    if (action === "exit" || action === "confirm-exit") {
      this.working = true;
      try {
        if (this.session)
          try {
            await this.session.exit();
          } catch (error) {
            console.warn("Leaving the tag room failed", error);
          }
        forgetRoom();
        this.destroy();
        await this.onExit();
      } finally {
        this.working = false;
        if (this.alive) this.render();
      }
      return;
    }

    if (action === "character") {
      if (this.session) return;
      this.character = id;
      this.level = rememberedLevel(this.profile, id);
      this.render();
      return;
    }
    // Random: an unlocked character, picked like a tap on its portrait, so it reaches the partner with the room hello as usual.
    if (action === "random-character") {
      if (this.session) return;
      const pick = pickRandomCharacter(
        this.content.playable.filter((i) => this.profile.unlocked.includes(i)),
        this.character,
      );
      this.character = pick;
      this.level = rememberedLevel(this.profile, pick);
      this.render();
      this.root
        .querySelector(`.tag-character-grid [data-id="${pick}"]`)
        ?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (action === "variant") {
      if (this.session) return;
      this.variants[this.character] = id;
      this.render();
      return;
    }

    if (action === "reconnect") {
      await this.session?.reconnect();
      return;
    }

    if (action === "back") {
      if (!this.session && this.screen === "join") {
        this.screen = "select";
        this.status = "";
        this.render();
        this.sceneChanged();
        return;
      }

      if (
        !this.session ||
        (this.session.seat ?? this.session.peer.seat) !== 0 ||
        (this.view && this.view.phase !== "lobby")
      )
        return;

      this.working = true;
      clearTimeout(this.tap?.timer);
      this.tap = null;

      try {
        const session = this.session;

        if (session) {
          session.onView = () => {};
          session.onDuel = () => {};
          session.onStatus = () => {};
          await session.pause();
          await session.peer.close();
          session.engine?.destroy();
        }

        this.session = null;
        this.view = null;
        this.screen = "select";
        this.status = "";
        this.tab = "deck";
        this.selection.clear();

        await this.onBack(this.profile);
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (action === "join") {
      this.typedJoin = false;
      this.hostSlot = this.resumeSlot = this.resumeRun = null;
      this.screen = "join";
      this.status = "";
      (this.roomBrowser ??= new RoomBrowser()).reset();
      this.render();
      this.sceneChanged();
      this.loadRooms();
      return;
    }
    // Room list (room-list.js): a listed room joins like a typed code.
    if (action === "room-refresh") {
      this.loadRooms();
      return;
    }
    if (action === "room-page") {
      this.roomBrowser?.setPage(el.dataset.page);
      this.redrawRooms();
      return;
    }
    // Full and running rooms are listed to watch (spectate-ui.js); a join answered with a watch ticket opens it too.
    // Spectate (user, 2026-12-23): the room list's Spectate on an open room and the Spectate button for a typed code
    // watch without taking a seat.
    if (action === "watch-listed" || action === "watch-room") {
      const code =
        action === "watch-room"
          ? String(
              document.getElementById("tag-code")?.value || this.joinCode || "",
            )
              .trim()
              .toUpperCase()
          : el.dataset.code || "";
      if (this.working || !isCode(code)) return;
      const endpoint = await this.endpoint();
      this.onSpectate({ kind: "tag", code, endpoint });
      return;
    }
    if (action === "join-listed") {
      if (this.working || !isCode(el.dataset.code || "")) return;
      return this.action("join-room", el);
    }

    if (action === "finale-mode" || action === "finale-pick") {
      this.working = true;
      try {
        await this.session.request(
          action,
          action === "finale-mode" ? el.dataset.mode : Number(el.dataset.index),
        );
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (action === "finale-ready" || action === "finale-unready") {
      const over =
        action === "finale-ready" && !this.deckSize().fixed
          ? overCopyLimit(this.view.run, (id) => this.cardById(id))
          : [];
      if (over.length) {
        this.dialog(
          copyLimitTitle(over),
          copyLimitBody(over, "press Ready to duel"),
        );
        return;
      }
      this.working = true;
      try {
        await this.session.request(
          action,
          action === "finale-ready" ? [...this.view.run.selected] : null,
        );
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (action === "loop-vote") {
      this.working = true;
      try {
        await this.session.request(
          "loop-vote",
          !this.view.loopVotes?.[this.view.seat],
        );
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }
    if (action === "finale-vote" || action === "finale-skip") {
      this.working = true;
      try {
        await this.session.request(
          action,
          action === "finale-vote"
            ? !this.view.finale?.votes?.[this.view.seat]
            : null,
        );
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    if (
      action === "cursed-choose" ||
      action === "cursed-reroll" ||
      action === "cursed-skip"
    ) {
      this.working = true;
      try {
        await this.session.request(action, el.dataset.relic);
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    // Dec 23c (Discord TalDaBoris, dev: "Fair will do"): selling asks first, like solo; Cancel goes back to the relics.
    if (action === "sell-relic") {
      if (this.view.paused || !this.session.connected) return;
      const relic = el.dataset.relic,
        coins = Math.floor((this.content.artifacts[relic]?.[1] || 0) / 2);
      this.dialog(
        "Sell this relic?",
        `<p>Sell ${esc(this.content.artifacts[relic]?.[0] || relic)} for ${coins} coins?</p><div class="difficulty-confirm-actions">${button("Cancel", "relics")}${button("Sell", "sell-relic-confirm", `class="primary" data-relic="${esc(relic)}"`)}</div>`,
      );
      return;
    }
    if (action === "sell-relic-confirm") {
      if (this.view.paused || !this.session.connected || el.disabled) return;
      el.disabled = true;
      this.working = true;
      try {
        const result = await this.session.request(
          "sell-relic",
          el.dataset.relic,
        );
        this.notice?.(
          `Sold ${this.content.artifacts[result.relic]?.[0] || "relic"} for ${result.coins} coins.`,
        );
      } finally {
        this.working = false;
        this.render();
      }
      // Dec 23c: back to the relics window the sale started from (the confirm window replaced it).
      if (document.querySelector("#modal[open]")) this.relicsDialog();
      return;
    }
    if (
      (action === "shop-lock" || action === "select") &&
      /changed their picks/.test(this.status)
    )
      this.status = "";
    if (action === "shop-lock") {
      const view = this.view;
      if (view.paused || !this.session.connected || view.phase !== "shop")
        return;
      if (
        el.dataset.intent === "next" &&
        view.run.reward_slots?.kind === "deck" &&
        view.run.reward_slots.pending
      ) {
        this.showRewards?.();
        return;
      }
      this.working = true;
      try {
        await this.flushCart();
        const intent =
          this.view.shopping?.locks?.[this.view.seat] === el.dataset.intent
            ? null
            : el.dataset.intent;
        await this.session.request("shop-lock", {
          intent,
          cartRev: this.view.shopping?.cartRev,
        });
        playUISound("shop-select");
      } finally {
        this.working = false;
        if (this.alive && this.view?.phase !== "duel") this.render();
      }
      return;
    }

    if (action === "start") {
      this.working = true;
      try {
        await this.session.request("start");
      } finally {
        this.working = false;
        this.render();
      }
      return;
    }

    // Host opens a window with the room's settings and the save slots (tag-host.js); "Open the room" hosts a new run in
    // the chosen slot or the saved one (storage.tag_slots, tag-resume in mobile_backend.py).
    if (action === "host-pick") {
      if (this.working) return;
      const slots = await this.backend("tag-slots");
      this.host = { slots, ...firstHostSlot(slots) };
      this.showHostWindow();
      return;
    }
    if (action === "host-level") {
      await this.chooseLevel(el.dataset.level);
      return;
    }
    if (action === "player-name") {
      this.toast?.(el.dataset.name);
      return;
    }
    if (action === "host-players") {
      this.host.players = Number(el.dataset.players);
      this.showHostWindow();
      return;
    }
    if (action === "host-spaces") {
      this.host.extraZones = Number(el.dataset.spaces);
      this.showHostWindow();
      return;
    }
    if (action === "host-listed") {
      setListed(el.dataset.listed);
      this.showHostWindow();
      return;
    }
    if (action === "host-slot") {
      const slot = +el.dataset.slot,
        run = this.host.slots.find((entry) => entry.slot === slot)?.run;
      Object.assign(this.host, { slot, resume: !!run });
      this.showHostWindow();
      return;
    }
    if (action === "host-resume") {
      this.host.resume = !!el.dataset.resume;
      this.showHostWindow();
      return;
    }
    if (action === "host-open") {
      const { slots, slot, resume } = this.host,
        run = slots.find((entry) => entry.slot === slot)?.run || null,
        resumed = resume && run;
      document.querySelector("#modal")?.close();
      this.hostSlot = resumed ? null : slot;
      this.resumeSlot = resumed ? slot : null;
      this.resumeRun = resumed || null;
      this.hostPlayers = resumed ? run.characters.length : this.host.players;
      this.hostSpaces = this.host.extraZones || 0;
      await this.action("host", el);
      return;
    }
    // Quick Match (quick-match.js): a new run in the first empty save slot, or the slot the player picks to overwrite.
    if (action === "quick") {
      if (this.working || this.session) return;
      const slots = await this.backend("tag-slots"),
        free = slots.find((entry) => !entry.run);
      if (!free) {
        this.quickSlotsWindow(slots);
        return;
      }
      this.startQuickMatch(free.slot);
      return;
    }
    if (action === "quick-slot") {
      if (this.working || this.session) return;
      this.startQuickMatch(+el.dataset.slot);
      return;
    }
    if (action === "quick-cancel") {
      this.quick?.cancel();
      return;
    }
    if (["host", "join-room", "rejoin"].includes(action)) {
      // Enter in the code box, or a second tap, used to send another join while the first was still waiting.
      if (this.working) return;

      const listed = el.dataset?.code || "",
        code = action === "rejoin" ? el.code : listed || this.joinCode;
      this.typedJoin = action === "join-room" && !listed;
      if (action === "join-room" && !isCode(code))
        throw Error("Enter the five-character room code.");

      this.working = true;
      this.status = "";
      this.render();

      try {
        const endpoint = await this.endpoint();

        const hosting = action === "host" || action === "rejoin";
        // Quick Match rooms (user, 2026-12-10: "disable the cheat menu in matchmaking"): mobile.js cheatVisible hides the cheat
        // panel while this is set. A rejoin keeps the saved room's mark (rejoinSavedRoom); any other host or join clears it.
        if (action !== "rejoin")
          this.quickRoom = !!(this.quickHosting || this.quickJoining);
        this.session = new TagSession({
          endpoint,
          sleeve: this.sleeve(),
          character: this.character,
          variant: this.chosenVariant(),
          profile: this.profile,
          level: this.level,
          easy: !!this.easy,
          mode: this.mode || "",
          slot: hosting && !this.resumeSlot ? (this.hostSlot ?? null) : null,
          resumeSlot: hosting ? (this.resumeSlot ?? null) : null,
          extraZones: this.quickHosting ? 0 : this.hostSpaces,
          content: this.content,
          backend: this.backend,
          onView: (nextView) => this.update(nextView),
          onDuel: (snapshot, cues) => this.onDuel(snapshot, cues),
          onAbandoned: () => {
            this.status = "Your tag partner abandoned you";
            this.dialog(
              "Your tag partner abandoned you",
              `<p>Your partner left the tag room.</p>${button("Return to title", "return-title", 'class="primary"')}`,
            );
          },
          randomCards: this.randomCards,
          onPacks: (event) => {
            this.packQueue = this.packQueue
              .then(async () => {
                await this.onGoldenCards();
                return !this.alive || !this.openPacks
                  ? undefined
                  : new Promise((resolve) =>
                      this.openPacks(
                        event.packs,
                        resolve,
                        event.buyer === this.view?.seat
                          ? ownedBefore(this.view?.run?.pool, event.packs)
                          : null,
                      ),
                    );
              })
              .catch((error) => this.error(error));
          },
          onStatus: (state, detail) => {
            this.status =
              state === "connected" || state === "waiting"
                ? ""
                : state === "error"
                  ? friendlyError(detail)
                  : ["disconnected", "failed", "reconnecting"].includes(state)
                    ? ""
                    : state === "signaling-error"
                      ? "Room service unavailable — retrying"
                      : "";

            this.onStatus(state, detail);
            if (this.view?.phase !== "duel" && state !== "route") this.render();
          },
        });

        // A resumed run is listed under its own host duelist and level, not the one picked on this screen.
        const resumed =
            action === "host" && this.resumeSlot ? this.resumeRun : null,
          listCharacter = resumed?.characters?.[0] ?? this.character,
          listEasy = resumed ? resumed.easy : !!this.easy,
          listLevel = resumed ? resumed.challenge_level : this.level;
        const listing =
            action === "host" && !this.quickHosting
              ? listingBody(this.content.characters[listCharacter]?.name)
              : {},
          size =
            !this.quickHosting && this.hostPlayers > 2
              ? { players: this.hostPlayers }
              : {};
        const room = await this.session[action === "host" ? "host" : "join"](
          ...(action === "join-room" || action === "rejoin"
            ? [code]
            : [
                listing.listed
                  ? {
                      ...listing,
                      version: roomVersion(replayVersion),
                      character: listCharacter,
                      level: listEasy ? 0 : listLevel,
                      ...(listEasy ? { easy: true } : {}),
                      ...size,
                    }
                  : size,
              ]),
        );
        localStorage.setItem("tag-last-code", room.code);
        if (action !== "rejoin")
          rememberRoom({
            code: room.code,
            character: this.character,
            variant: this.chosenVariant(),
            level: this.level,
            easy: !!this.easy,
            mode: this.mode || "",
            started: false,
            ...(this.quickRoom ? { quick: true } : {}),
            ...(action === "host"
              ? {
                  slot: this.resumeSlot ? null : (this.hostSlot ?? null),
                  resumeSlot: this.resumeSlot ?? null,
                  resumeRun: this.resumeRun ?? null,
                }
              : {}),
          });
      } catch (error) {
        this.session?.peer.suspend();
        this.session = null;
        if (error.spectate) {
          const spec = {
            ...error.spectate,
            ticket: { watch: error.spectate.key },
            notice: error.message,
          };
          setTimeout(() => this.onSpectate(spec), 0);
          return;
        }
        throw error;
      } finally {
        this.working = false;
        this.render();
        this.sceneChanged();
      }
      return;
    }

    if (action === "deck-filter") {
      this.deckFilter = el.dataset.filter;
      this.render();
      return;
    }

    if (
      action === "view-deck" &&
      fixedDeck(this.view.run, this.content.characters[this.view.run.character])
    ) {
      this.dialog(
        "Your deck",
        `<p>${this.content.characters[this.view.run.character].copycat ? "Copy of opponent's deck" : "Chosen reward deck"}</p>`,
      );
      return;
    }

    if (action === "view-deck") {
      this.dialog(
        "Your deck",
        `<div class="cardgrid">${this.view.run.selected.map((i) => `<button data-tag="inspect" data-id="${this.view.run.pool[i]}"><img src="${this.image(this.view.run.pool[i])}"></button>`).join("")}</div>`,
      );
      return;
    }

    if (action === "inspect") {
      this.inspect(id);
      return;
    }

    if (action === "pack") {
      this.inspectPack(el.dataset.pack);
      return;
    }

    if (
      action === "shop-back" ||
      (action === "opponents" && this.view?.phase === "shop")
    ) {
      this.tab = "opponents";
      this.render();
      this.flushShopDeck().catch((error) => this.error(error));
      return;
    }

    if (action === "deck" || action === "opponents") {
      if (action === "deck") this.deckOrderKey = null;
      this.tab = this.content.characters[this.view?.run?.character]?.copycat
        ? "opponents"
        : action;
      this.render();
      return;
    }

    if (action === "item") {
      const item = this.view.run.shop[index];
      if (item.kind === "single") {
        this.inspect(item.id);
        return;
      }

      if (item.kind === "artifact") {
        this.dialog(
          "",
          relicCard(this.content, item.id, {
            price: item.sold
              ? ""
              : `<span>${item.price}</span><img src="assets/ui/coins.png" alt="coins">`,
          }),
        );
        return;
      }

      if (item.kind === "pack") {
        this.inspectPack(item.id);
        return;
      }

      this.dialog(
        item.name,
        `<p>Adds these cards to your collection. ${item.price} gold</p><div class="cardgrid">${[...new Set(item.cards)].map((id) => `<button class="cardbtn" data-tag="inspect" data-id="${id}"><img loading="lazy" src="${this.image(id)}"><span>${esc(this.cardById(id)?.name || id)}</span></button>`).join("")}</div>`,
      );
      return;
    }

    if (action === "relics") {
      this.relicsDialog();
      return;
    }

    if (action === "scorecard") {
      if (this.showScorecard) await this.showScorecard();
      return;
    }

    if (action === "select") {
      const view = this.view,
        stock = view.run.shop[index],
        theirs = teammates(view).flatMap(
          (seat) => view.shopping?.carts?.[seat] || [],
        );
      if (
        !stock ||
        stock.sold ||
        view.phase !== "shop" ||
        !this.session.connected ||
        view.paused ||
        theirs.includes(index)
      )
        return;
      if (
        (this.content.characters[view.run.character].copycat ||
          this.content.characters[view.run.character].engine_deck) &&
        stock.kind !== "artifact"
      )
        return;
      if (this.selection.has(index)) this.selection.delete(index);
      else {
        if (
          stock.price +
            [...this.selection, ...theirs].reduce(
              (sum, i) => sum + (view.run.shop[i]?.price || 0),
              0,
            ) >
          view.run.gold
        ) {
          playUISound("count-coins");
          throw Error(CARTS_TOO_DEAR[view.characters.length]);
        }
        this.selection.add(index);
      }
      playUISound("shop-select");
      this.render();
      this.queueCart();
      return;
    }

    // Saved decks (deck-slots.js, user 2026-11-27): this player's own 3 slots, kept in their run by the host (deck-slots action).
    if (action === "deck-slots") {
      if (this.view?.run) this.dialog("Saved decks", this.deckSlotsWindow());
      return;
    }
    if (action === "deck-slot-save" || action === "deck-slot-overwrite") {
      const slotNumber = Number(el.dataset.slot),
        run = this.view?.run;
      if (!run || !this.session?.connected) return;
      if (action === "deck-slot-save" && deckSlots(run)[slotNumber]) {
        this.dialog(
          `Save over Deck ${slotNumber + 1}?`,
          saveOverMarkup(slotNumber, button),
        );
        return;
      }
      const slots = withSlot(
        run,
        slotNumber,
        slotFromDeck(run.pool, run.selected),
      );
      this.working = true;
      try {
        await this.session.request("deck-slots", slots);
        run.deck_slots = slots;
      } finally {
        this.working = false;
      }
      this.dialog("Saved decks", this.deckSlotsWindow());
      this.toast?.(`Deck ${slotNumber + 1} saved.`);
      return;
    }
    if (action === "deck-slot-load") {
      const slotNumber = Number(el.dataset.slot),
        view = this.view,
        run = view?.run,
        slot = run && deckSlots(run)[slotNumber];
      if (
        !slot ||
        fixedDeck(run, this.content.characters[run.character]) ||
        !tagDeckEditable(view)
      )
        return;
      document.querySelector("#modal")?.close();
      if (deckLocked(view)) await this.unlockForEdit();
      this.editDeck(deckFromSlot(run.pool, slot));
      playUISound("deck-select");
      this.render();
      this.toast?.(`Deck ${slotNumber + 1} loaded.`);
      return;
    }
    if (action === "deselect-all") {
      this.dialog(
        "Deselect all?",
        `<p>Take every card out of your deck?</p>${button("Deselect all", "deselect-all-confirm", 'class="primary"')}`,
      );
      return;
    }

    if (action === "deselect-all-confirm") {
      document.querySelector("#modal")?.close();
      const characterInfo = this.content.characters[this.view.run.character];
      if (fixedDeck(this.view.run, characterInfo)) return;
      if (deckLocked(this.view)) await this.unlockForEdit();
      this.editDeck([]);
      this.render();
      return;
    }

    if (action === "partner-card") return this.requestPartnerCard(el);

    if (action === "card") {
      if (
        fixedDeck(
          this.view.run,
          this.content.characters[this.view.run.character],
        ) ||
        !tagDeckEditable(this.view)
      )
        return;

      // What the tap meant when it was drawn (deck-stacks.js tapIntent): a full stack takes every copy out, − one copy.
      // It is resolved against the deck after any wait, so a quick second tap on a stale tile never puts a copy back.
      const tap = steadyTap(this.view.run, tapIntent(el, "index"));

      // Editing a locked-in deck unlocks the pick first; press the swords again when it's done.
      if (deckLocked(this.view)) await this.unlockForEdit();

      // The copy limit stops the add, as in solo (TheLarvi, Discord 2026-12-19: Tag let a 4th copy in and only warned at the
      // swords). tapLimit: 3, 1 with Singleton Pact, none with Broken Limiter, or a mod's per-card list.
      const run = this.view.run,
        limit = tapLimit(run, (id) => this.cardById(id)),
        { selected, blocked } = applyTaps(run, run.selected, [tap], limit);
      if (blocked) {
        this.toast?.(
          typeof limit === "function"
            ? "You have the most copies of that card your Deck rules allow."
            : copyLimitToast(run),
        );
        return;
      }

      // Taps that arrive within one frame redraw once (Nori, Discord 2026-11-20): the redraw still lands before the next paint.
      this.editDeck(selected);
      playUISound("deck-select");
      this.renderSoon();
      return;
    }

    // The tile asks first; only the tick on it spends the team's coins.
    if (action === "reveal-opponent") {
      if (!el.dataset.confirmed)
        return askReveal(id, (opponent) =>
          redrawTile(opponent, this.opponentPortrait(opponent)),
        );
      if (!acceptReveal()) return;
    }

    this.working = true;

    try {
      if (action === "reveal-opponent") {
        await playPortraitReveal({
          before: this.root.querySelector(
            `[data-encounter="${id}"] .encounter-hero`,
          ),
          update: async () => {
            await this.session.request("reveal-opponent", id);
            this.render();
          },
          after: () =>
            this.root.querySelector(`[data-encounter="${id}"] .encounter-hero`),
          active: () => this.alive && this.view?.phase === "draft",
        });
      } else if (action === "boss-reroll") {
        await this.session.request("boss-reroll", id);
      } else if (action === "peek-deck") {
        const ids = await this.session.request("peek-deck", id);
        this.dialog(
          "Opponent deck",
          `<div class="cardgrid opponent-deck-grid">${ids.map((id) => `<button class="cardbtn" data-tag="inspect" data-id="${id}"><img src="${this.image(id)}"></button>`).join("")}</div>`,
        );
      } else if (action === "choose") {
        this.view.run.opponent = id;
        this.saveDraft();
        this.render();
      } else if (action === "auto") {
        this.view.run.selected = await this.backend(
          "tag-auto-preview",
          this.view.run,
        );
        this.saveDraft();
        this.render();
      }

      // The swords lock in at once: the deck and this opponent. On the locked opponent they unlock; on another, they move the lock.
      else if (action === "lock-opponent") {
        const view = this.view,
          run = view.run,
          characterInfo = this.content.characters[run.character],
          main = mainDeckCount(run, (id) => this.cardById(id));

        if (view.ready[view.seat] && view.opponents[view.seat] === id)
          await this.session.request("unready");
        else {
          const minimum = deckMinimum(run, characterInfo);

          const maximum = deckMaximum(run, characterInfo);
          if (
            !fixedDeck(run, characterInfo) &&
            (main < minimum || main > maximum)
          ) {
            this.tab = "deck";
            throw Error(
              `Your main deck has ${main} cards. Choose ${minimum} to ${maximum} cards, then press the swords again.`,
            );
          }

          const over = fixedDeck(run, characterInfo)
            ? []
            : overCopyLimit(run, (id) => this.cardById(id));
          if (over.length) {
            this.tab = "deck";
            this.render();
            this.dialog(copyLimitTitle(over), copyLimitBody(over));
            return;
          }

          // Copycat Mirror's relic for this Duel, asked once the opponent is picked (mobile.js askCopycat; user Dec 11).
          await this.askCopycat(this.view?.run || run);
          // A starting choice relic's pick (Relic Picker, Card Picker, Name Changer, weighted relics) comes first.
          if (pendingRelicChoice(this.view?.run)) await this.onRelicChoices();
          run.opponent = id;
          this.saveDraft();
          await this.session.request("ready", {
            selected: run.selected,
            opponent: id,
          });
        }
      } else if (action === "inspect") this.inspect(id);
      else if (["unready"].includes(action)) await this.session.request(action);
    } finally {
      this.working = false;
      if (
        this.alive &&
        this.view &&
        this.view.phase !== "duel" &&
        ["lock-opponent", "unready", "boss-reroll", "reveal-opponent"].includes(
          action,
        )
      )
        this.render();
    }
  }

  // Card marks (card-marks.js): shown at once, then sent to the host, which keeps them in this player's run for the
  // weighting. Marks are not deck edits, so they work while locked in and travel straight away.
  async cycleMark(el) {
    const view = this.view;
    if (
      !view?.run ||
      this.marking ||
      view.paused ||
      !this.session?.connected ||
      !tagDeckEditable(view)
    )
      return;
    const id = Number(el.dataset.cardMark),
      next = nextMark(cardMark(view.run, id)),
      old = view.run.card_marks;
    view.run.card_marks = { ...(old || {}) };
    if (next) view.run.card_marks[id] = next;
    else delete view.run.card_marks[id];
    paintMarks(this.root, view.run, id);
    playUISound("deck-select");
    this.marking = true;
    try {
      await this.session.request("mark", [id, next]);
      this.onRunMark(view.run.character, id, next);
    } catch (error) {
      if (this.view === view) {
        view.run.card_marks = old;
        paintMarks(this.root, view.run, id);
      }
      this.error(error);
    } finally {
      this.marking = false;
    }
  }
  // A tap on one of the teammate's cards in the deck editor (partner-cards.js): asks for the copy or takes the request
  // back. No deck edit, so it works while locked in. Quick taps build on the list still on its way to the host.
  async requestPartnerCard(el) {
    const view = this.view,
      shared = view && sharedCollection(view, this.partnerRequests);
    if (!shared || view.paused || !this.session?.connected) return;
    const cards = requestsAfterTap(
      shared,
      steadyTap(shared.run, tapIntent(el, "index")),
    );
    if (!cards) return this.renderSoon();
    this.partnerRequests = cards;
    playUISound("deck-select");
    this.renderSoon();
    try {
      await this.session.request("trade-request", { id: view.trade.id, cards });
    } finally {
      if (this.partnerRequests === cards) {
        this.partnerRequests = null;
        this.renderSoon();
      }
    }
  }
  // The saved deck slots window for this run's deck.
  deckSlotsWindow() {
    const run = this.view.run;
    return deckSlotsMarkup({
      run: run,
      pool: run.pool,
      selected: run.selected,
      lookup: (id) => this.cardById(id),
      image: this.image,
      action: button,
    });
  }
  // Unlocks (un-readies) this player so the deck can be edited again.
  async unlockForEdit() {
    this.working = true;
    try {
      await this.session.request(
        finaleDecksOpen(this.view) ? "finale-unready" : "unready",
      );
    } finally {
      this.working = false;
    }
  }

  // Keeps the draft deck choice in localStorage (draftKey) so a reload does not lose it.
  saveDraft() {
    if (
      !this.draftKey ||
      (this.view?.phase !== "draft" && !finaleDecksOpen(this.view))
    )
      return;

    this.localDraft = {
      selected: [...this.view.run.selected],
      opponent: this.view.run.opponent,
    };

    localStorage.setItem(this.draftKey, JSON.stringify(this.localDraft));
  }

  // Takes each new room view from the host, keeps the 'tag-active-room' note current, and redraws what changed.
  update(view) {
    const room = savedRoom();
    if (room && room.code === this.session?.code) {
      if (
        ["complete", "gameover"].includes(view.phase) &&
        !finaleInSetup(view)
      ) {
        this.endedRoom = room;
        forgetRoom();
      } else if (view.phase !== "lobby" && !room.started)
        rememberRoom({ ...room, started: true });
    }
    // The run's end forgot the room; a final duel being prepared can be rejoined after a reload again.
    else if (finaleInSetup(view) && this.endedRoom?.code === this.session?.code)
      rememberRoom({ ...this.endedRoom, started: true });

    if (
      /That choice is stale|Wait for your teammate\.|No active duel\.|The carts changed|already picked that item|That boss has already changed|State changed/.test(
        this.status,
      )
    )
      this.status = "";

    view = structuredClone(view);
    this.hostDeck = JSON.stringify(view.run?.selected); // before this device's own edits go over it
    // Absolute Random in Tag (2026-11-16): open this player's free Random Packs once, then clear them on the host.
    const free = view.run?.free_packs;
    if (
      free?.length &&
      this.freePacksShown !== JSON.stringify(free) &&
      this.openPacks
    ) {
      this.freePacksShown = JSON.stringify(free);
      this.packQueue = this.packQueue
        .then(async () => {
          await this.session?.randomLoad;
          if (!this.alive) return;
          await new Promise((resolve) => this.openPacks(free, resolve));
          await this.session?.request("free-packs-seen");
        })
        .catch((error) => this.error(error));
    }

    if (view.phase === "draft" || finaleDecksOpen(view)) {
      const key = deckDraftKey(view, this.session.code);

      if (this.draftKey !== key) {
        this.draftKey = key;
        try {
          this.localDraft = JSON.parse(localStorage.getItem(key) || "null");
        } catch {
          this.localDraft = null;
        }
        // A deck edited in the shop that the host had not confirmed yet carries into opponent select.
        const shopDeck = this.shopDeck;
        if (
          !this.localDraft &&
          shopDeck?.code === this.session.code &&
          shopDeck.round === view.run.round &&
          shopDeck.selected.every((i) => i < view.run.pool.length)
        )
          this.localDraft = {
            selected: [...shopDeck.selected],
            opponent: null,
          };
        this.shopDeck = null;
      }

      if (this.localDraft && !deckLocked(view)) {
        view.run.selected = [...this.localDraft.selected];
        if (view.phase === "draft")
          view.run.opponent = view.run.routes.includes(this.localDraft.opponent)
            ? this.localDraft.opponent
            : null;
        // Edits the host doesn't have yet: made in the shop, before a reload, or while the connection was gone.
        if (JSON.stringify(this.localDraft.selected) !== this.hostDeck)
          this.shareDeckSoon();
      }
    } else if (this.draftKey) {
      localStorage.removeItem(this.draftKey);
      this.draftKey = null;
      this.localDraft = null;
    }

    const before = this.view?.phase,
      lastShop = before === "shop" ? this.view.shopping : null;
    if (view.phase === "shop") {
      // A trade renumbers the collection, so a shop deck edit the host hadn't confirmed when the trade began is dropped.
      if (view.trade && view.trade.status !== "idle") this.shopDeck = null;
      const shopDeck = this.shopDeck;
      if (
        shopDeck &&
        (shopDeck.code !== this.session.code ||
          shopDeck.round !== view.run.round ||
          shopDeck.selected.some((i) => i >= view.run.pool.length))
      )
        this.shopDeck = null;
      else if (shopDeck) {
        if (
          shopDeck.sent &&
          JSON.stringify(shopDeck.selected) ===
            JSON.stringify(view.run.selected)
        )
          this.shopDeck = null;
        else view.run.selected = [...shopDeck.selected];
      }
      // The host's cart wins, except while this player's own taps are still on their way.
      if (!this.cartDirty)
        this.selection = new Set(view.shopping?.carts?.[view.seat] || []);
      const cartsOf = (shopping) =>
          JSON.stringify(
            teammates(view).map((seat) => shopping?.carts?.[seat] || []),
          ),
        locks = view.shopping?.locks || [];
      if (
        lastShop?.locks?.[view.seat] === "buy" &&
        !locks[view.seat] &&
        lastShop.event?.id === view.shopping?.event?.id &&
        cartsOf(lastShop) !== cartsOf(view.shopping)
      )
        this.status = "Your teammate changed their picks. Press Buy again.";
    } else if (before === "shop" || !view.phase) {
      this.selection.clear();
      this.cartDirty = false;
      clearTimeout(this.cartTimer);
    }
    if (view.phase !== "shop" && view.phase !== "draft") this.shopDeck = null;
    const event = view.phase === "shop" ? view.shopping?.event : null,
      fresh =
        !!event &&
        this.shopEventSeen !== undefined &&
        event.id !== this.shopEventSeen;
    this.shopEventSeen =
      view.phase === "shop" ? (event?.id ?? null) : undefined;
    const previousArt =
      fresh && event.kind === "reroll" && before === "shop"
        ? juice.shopArt(this.root)
        : null;

    const entrance =
      this.view?.phase === "lobby" && view.phase === "draft"
        ? captureCharacterEntrance(
            this.root.querySelectorAll(".tag-player-portrait>img")[view.seat] ||
              this.root.querySelector(".duelist-hero>img"),
          )
        : null;

    const scroll = saveDeckScroll(tagDeckArea(this.root));

    if (before === "duel" && view.phase !== "duel")
      this.resetDeckFilters(false);
    // After a duel the shop shows first; after the shop, opponent select. A deck editor that is open stays open.
    if (before === "duel" && view.phase === "shop") this.tab = "opponents";
    // The final duel's deck step opens on its overview, not in the editor.
    if (finaleDecksOpen(view) && !finaleDecksOpen(this.view))
      this.tab = "opponents";
    this.view = view;
    this.updateFinaleClock(); // stops it when the duel starts, which draws no Tag screen
    if (view.phase !== "shop") keeperTalk.hush();
    this.updateRoomBadge();
    this.profile = view.profile;
    this.saveProfile(view.profile);
    this.onView(view);

    if (view.phase !== "duel") {
      this.render();
      restoreDeckScroll(tagDeckArea(this.root), scroll);
    }

    if (fresh)
      this.playShopEvent(event, previousArt).catch((error) =>
        this.error(error),
      );
    // A golden card or DNA Rewrite choice still open (after a reload, or the teammate's Golden Sleeve) is offered again:
    // Next duel waits for it.
    else if (
      view.phase === "shop" &&
      view.shopping?.choosing?.[view.seat] &&
      !this.offeringChoice
    ) {
      this.offeringChoice = true;
      this.packQueue
        .then(() => this.alive && this.onGoldenCards())
        .catch((error) => this.error(error))
        .finally(() => {
          this.offeringChoice = false;
        });
    }

    if (view.phase === "draft" && view.run.round === 0)
      this.openStartingPacks(view, entrance);
    // A starting choice relic (choice_relics.start_choices) asks before the first duel, once the starting packs are seen.
    if (
      view.phase === "draft" &&
      pendingRelicChoice(view.run) &&
      !this.offeringChoice
    ) {
      this.offeringChoice = true;
      this.packQueue
        .then(() => this.alive && this.onRelicChoices())
        .catch((error) => this.error(error))
        .finally(() => {
          this.offeringChoice = false;
        });
    }

    if (
      (!before || before === "duel") &&
      ["shop", "complete"].includes(view.phase) &&
      view.run.reward_slots?.pending
    )
      this.showRewards?.();
    // A victory deck still to choose holds the team in the shop (tag_campaign reward_waiting): with no window open, the
    // choice comes back so it can't be lost (IceRain on Discord, 2026-11-28).
    else if (
      before === "shop" &&
      view.phase === "shop" &&
      view.run.reward_slots?.kind === "deck" &&
      view.run.reward_slots.pending &&
      !document.querySelector("#modal")?.open
    )
      this.showRewards?.();
  }

  // The shareable run card, as on the solo ending. View updates re-render the ending, so the drawn card is kept and put back.
  endCard(run) {
    const slot = this.root.querySelector(".tag-run-card-slot");
    if (!slot) return;
    const key = [
      this.session?.code,
      run.started_at,
      run.character,
      run.stage,
      run.round,
      run.gold,
      (run.artifacts || []).join(),
    ].join(":");
    if (this.runCard?.key !== key) {
      const box = document.createElement("div");
      box.className = "tag-run-card";
      box.innerHTML = `<figure class="run-card"><canvas class="run-card-canvas" width="1080" height="1350" role="img" aria-label="Run summary"></canvas></figure><div class="run-card-share">${button('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>Copy image', "copy-run-card", 'class="primary run-card-copy" disabled')}${button('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>Download', "save-run-card", 'class="run-card-copy run-card-save" disabled')}${runCardDeckButton("data-tag")}<p class="run-card-status" role="status" aria-live="polite"></p></div>`;
      const canvas = box.querySelector("canvas"),
        card = (id) =>
          this.cardById(Number(id)) ||
          this.content.tokenCards?.find(
            (candidate) => candidate.id === Number(id),
          );
      this.runCard = { key, box, run: run };
      mountRunCard(canvas, run, {
        content: this.content,
        character: this.content.characters[run.character],
        card,
        cardImage: this.image,
        relicImage,
        assetURL,
      })
        .then((ready) => {
          if (this.runCard?.box !== box) return;
          // Left the ending before the artwork loaded: draw it again on the way back.
          if (!ready) {
            this.runCard = null;
            return;
          }
          box
            .querySelectorAll(".run-card-copy")
            .forEach((copyButton) => (copyButton.disabled = false));
          offerRunCardDeck(box);
        })
        .catch((error) => {
          console.error(error);
          const status = box.querySelector(".run-card-status");
          if (status)
            status.textContent = "The run summary image could not be drawn.";
        });
    }
    slot.replaceWith(this.runCard.box);
  }

  // Plays the character entrance, then opens the run's starting packs: once per run and seat, remembered in
  // localStorage ('tag-starting-packs:...' = '1'; the key format must stay).
  openStartingPacks(view, entrance) {
    // Keyed by the run, not the room: a saved run continued in a new room (Tag save slots, 2026-11-29) has a new code and
    // must not open its starting packs again. The room-code key is still read for runs that were open before.
    const run = view.run,
      characterInfo = this.content.characters[run.character],
      key =
        "tag-starting-packs:" +
        view.seat +
        ":" +
        run.started_at +
        ":" +
        run.character,
      roomKey =
        "tag-starting-packs:" +
        this.session.code +
        ":" +
        view.seat +
        ":" +
        run.started_at;

    if (
      characterInfo.copycat ||
      characterInfo.engine_deck ||
      !run.packs?.length ||
      !this.openPacks ||
      (run.round || 0) > 0 ||
      this.startingPacksKey === key ||
      localStorage.getItem(key) ||
      localStorage.getItem(roomKey)
    )
      return;

    this.startingPacksKey = key;

    const packs = run.packs.map((cards, i) => ({ id: run.pack_ids[i], cards }));

    this.packQueue = this.packQueue
      .then(async () => {
        if (!this.alive) return;

        await new Promise((resolve) => {
          let opened = false;

          const show = () => {
            opened = true;
            if (!this.alive) {
              resolve();
              return;
            }
            this.closeStartingPacks = this.openPacks(
              packs,
              () => {
                this.closeStartingPacks = null;
                localStorage.setItem(key, "1");
                resolve();
              },
              ownedBefore(run.pool, packs),
            );
          };

          characterEntrance(entrance, show)
            .then(() => {
              if (!opened) {
                this.startingPacksKey = null;
                resolve();
              }
            })
            .catch((error) => {
              this.error(error);
              resolve();
            });
        });
      })
      .catch((error) => this.error(error));
  }

  // Removes listeners and timers when the player leaves Tag.
  destroy() {
    this.quick?.cancel();
    setChatPlace(null);
    clearTimeout(this.cartTimer);
    clearTimeout(this.deckTimer);
    cancelCharacterEntrance();
    this.closeStartingPacks?.();
    this.closeStartingPacks = null;
    this.root.removeEventListener("contextmenu", this.context);
    this.roomBadge?.remove();
    document.body.classList.remove("room-code-shown");
    clearTimeout(this.finaleRollTimer);
    this.finaleClock?.stop();
    this.cancelTradeHold();
    this.root.removeEventListener("pointerup", this.cancelTradeHold);
    this.root.removeEventListener("pointercancel", this.cancelTradeHold);
    this.root.removeEventListener("scroll", this.cancelTradeHold, true);
    window.visualViewport?.removeEventListener("resize", this.viewport);
    window.removeEventListener("ygo-ui-scale", this.viewport);
    this.root.style.removeProperty("--tag-visible-height");
    this.alive = false;
    clearTimeout(this.tap?.timer);
    document.removeEventListener("click", this.click, true);
    document.removeEventListener("pointerdown", this.down);
    this.root.removeEventListener("pointermove", this.move);
  }
}
