// The window behind Host in Tag Duels (user, 2026-12-25, UI idea 51.2, like the Draft Duels one): Challenge level, who
// can join, the room's name and the save slot, so the lobby shows none of them. Markup only; tag-ui.js opens the
// window, keeps the choices and hosts. The Challenge level buttons also stand in Tag's Quick Match window, because the
// search matches players by them. Rows and choice buttons share the Draft Host window's styles (_44-draft-host.scss).
import { unlockedLevel } from "../campaign/difficulty-preference.js";
import { MAX_EXTRA_ZONES } from "../engine/extra-zones.js";
import { modsInfo } from "../mods/mod-loader.js";
import { modModes } from "../mods/mod-modes-ui.js";
import { lastPlayed } from "../packs/experience-ui.js";
import { listingChoice, roomNameField } from "./room-list.js";

const DUELS_PER_LOOP = 9;
const RELICLESS_LEVEL = -1;

const esc = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

// One choice button. `key` finds the same button again after the window was drawn anew (tag-ui.js keeps the focus).
const choice = (text, key, chosen, attrs) =>
  `<button type="button" data-choice="${esc(key)}" aria-pressed="${!!chosen}" ${attrs}>${text}</button>`;

const row = (label, body, off = false) =>
  `<div class="draft-host-row${off ? " off" : ""}"><span>${label}</span><div class="draft-host-choices">${body}</div></div>`;

// The Challenge level a choice stands for, as data-level and back: "easy", "mode:<id>" (a mod's mode) or a number.
export const levelChoiceOf = ({ easy, mode, level }) =>
  easy ? "easy" : mode ? "mode:" + mode : String(level);
export function choiceToLevel(value) {
  if (value === "easy") return { easy: true, mode: "" };
  if (value.startsWith("mode:")) return { easy: false, mode: value.slice(5) };
  return { easy: false, mode: "", level: Number(value) };
}

// The row of Challenge level buttons. `chosen` is {easy, mode, level}.
export function tagLevelRow({ profile, character, content, chosen }) {
  const levels = Array.from(
      { length: unlockedLevel(profile, character) + 1 },
      (_, level) => [String(level), String(level)],
    ),
    current = levelChoiceOf(chosen);
  if (profile.relicless_unlocked)
    levels.unshift([String(RELICLESS_LEVEL), String(RELICLESS_LEVEL)]);
  const choices = [
    ["easy", "Easy"],
    ...levels,
    ...modModes(content).map((mode) => ["mode:" + mode.id, esc(mode.name)]),
  ];
  const note =
    current === String(RELICLESS_LEVEL)
      ? '<small class="tag-level-note">-1 · Disable all relics or curses</small>'
      : "";
  return `<div class="tag-level-row">${row(
    "Challenge level",
    choices
      .map(([value, text]) =>
        choice(
          text,
          "level:" + value,
          value === current,
          `data-tag="host-level" data-level="${esc(value)}"`,
        ),
      )
      .join("") + note,
  )}</div>`;
}

const levelName = (run) =>
  run.easy ? "Easy" : "Level " + (run.challenge_level ?? 0);
const duelistsOf = (run, content) =>
  run.characters.map((id) => content.characters[id]).filter(Boolean);

// One save slot to choose: both duelists and how far the run is, or "Empty".
function slotChoice({ slot, run }, chosen, content) {
  const duelists = run ? duelistsOf(run, content) : [],
    portraits = duelists
      .map(
        (duelist) =>
          `<img src="assets/${esc(duelist.sprite)}" alt="${esc(duelist.name)}">`,
      )
      .join(""),
    detail = run
      ? `<small>${levelName(run)}</small><small>Loop ${(run.loop || 0) + 1} · Duel ${Math.min(DUELS_PER_LOOP, (run.round || 0) + 1)}/${DUELS_PER_LOOP}</small>`
      : "<small>Empty</small>";
  return `<button type="button" class="tag-host-slot" data-tag="host-slot" data-slot="${slot}" data-choice="slot:${slot}" aria-pressed="${chosen}"><b>Slot ${slot}</b><span class="tag-host-slot-portraits">${portraits}</span>${detail}</button>`;
}

// Two to four players; a run that goes on keeps its size.
const playersRow = ({ players = 2 }) =>
  row(
    "Players",
    [2, 3, 4]
      .map((count) =>
        choice(
          `${count} players`,
          "players:" + count,
          count === players,
          `data-tag="host-players" data-players="${count}"`,
        ),
      )
      .join(""),
  );

// Columns of zones beside the usual five, for both sides, in every duel of the run (extra-zones.js). A run that goes on
// keeps them.
const spacesRow = ({ extraZones = 0 }) =>
  row(
    "Additional Field Spaces",
    Array.from({ length: MAX_EXTRA_ZONES + 1 }, (_, count) =>
      choice(
        String(count),
        "spaces:" + count,
        count === extraZones,
        `data-tag="host-spaces" data-spaces="${count}"`,
      ),
    ).join(""),
  );

// Extra Monster Zones come from mods, and only the usual field has room for them.
const spacesNote = ({ extraZones = 0 }) =>
  extraZones && modsInfo().active
    ? '<p class="draft-host-note">With added spaces, Extra Monster Zones from mods are off.</p>'
    : "";

// Which seats the joiners of a resumed run get.
const resumeNote = (players) =>
  players > 3
    ? "The first player to join plays Player 2, then Player 3 and Player 4."
    : players > 2
      ? "The first player to join plays Player 2, the next one Player 3."
      : "Whoever joins plays Player 2 and continues their deck.";

// What happens with the run in a full slot: continue it, or start over it.
function savedRunRow(run, resume, content) {
  const names = duelistsOf(run, content)
    .map((duelist) => esc(duelist.name))
    .join(" &amp; ");
  return `<div class="tag-host-saved"><p>${names} · <span>Last played: ${esc(lastPlayed(run.last_played_at))}</span></p><div class="draft-host-choices">${choice("Continue", "resume", resume, 'data-tag="host-resume" data-resume="1"')}${choice("Overwrite", "overwrite", !resume, 'data-tag="host-resume"')}</div><p class="draft-host-note">${resume ? resumeNote(run.characters.length) : "The new run replaces the run in this slot."}</p></div>`;
}

// The whole window. `host` is {slots, slot, resume, players, extraZones}: the save slots, the chosen one, whether its run
// goes on, and how many players and added columns of zones a new run has.
export function tagHostMarkup({ profile, character, content, chosen, host }) {
  const { listed } = listingChoice(),
    saved = host.slots.find((entry) => entry.slot === host.slot)?.run || null;
  // A run that goes on keeps its own level.
  const levelRow =
    saved && host.resume
      ? row("Challenge level", `<b>${levelName(saved)}</b>`)
      : tagLevelRow({ profile, character, content, chosen });
  return `<div class="draft-host-window tag-host-window"><div class="draft-host-group">${levelRow}${saved && host.resume ? row("Players", `<b>${saved.characters.length}</b>`) : playersRow(host)}${saved && host.resume ? row("Additional Field Spaces", `<b>${saved.extra_zones || 0}</b>`) : spacesRow(host)}${spacesNote(host)}${row(
    "Who can join",
    choice(
      "Everyone",
      "listed",
      listed,
      'data-tag="host-listed" data-listed="1"',
    ) + choice("With the code", "private", !listed, 'data-tag="host-listed"'),
  )}${row("Room name", roomNameField("Optional", !listed), !listed)}</div><div class="tag-host-slots-heading"><b>Save slot</b><small>Only the host keeps the save.</small></div><div class="tag-host-slots">${host.slots.map((entry) => slotChoice(entry, entry.slot === host.slot, content)).join("")}</div>${saved ? savedRunRow(saved, host.resume, content) : ""}<button type="button" class="main-action tag-host-open" data-tag="host-open">Open the room</button></div>`;
}

// The slot the window starts with: the first empty one for a new run, else the first run to continue.
export function firstHostSlot(slots) {
  const empty = slots.find((entry) => !entry.run);
  return { slot: (empty || slots[0])?.slot ?? null, resume: !empty };
}
