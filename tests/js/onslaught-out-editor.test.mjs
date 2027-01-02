// A player who is out of a duel: the deck editor they get, who may open it and what closes it; the surrender that puts
// them there; and the music of an online room once its duel is over.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { roomTrack } from "../../android/web/src/audio/music-config.js";
import {
  canEditWhileOut,
  closeOutEditor,
  openOutEditor,
  pressInOutEditor,
} from "../../android/web/src/onslaught/onslaught-out-editor.js";

beforeEach(() => {
  const layer = () => ({ remove: vi.fn(), contains: () => true });
  vi.stubGlobal("document", {
    createElement: layer,
    body: { append: vi.fn() },
    querySelector: () => null,
  });
});
afterEach(() => vi.unstubAllGlobals());

const player = (changes) => ({
  seat: 0,
  duelist: { pool: [1, 2] },
  game: { finished: null },
  isOut: () => true,
  startEditor: vi.fn(),
  renderEditor: vi.fn(),
  editorAction: vi.fn((action) => action === "toggle"),
  dialog: vi.fn(),
  ...changes,
});

it("opens only for a player who is out of a running duel", () => {
  for (const changes of [
    { isOut: () => false },
    { game: { finished: { player: 0 } } },
    { duelist: null },
  ]) {
    const ui = player(changes);
    expect(canEditWhileOut(ui)).toBe(false);
    openOutEditor(ui);
    expect(ui.outEditor).toBeUndefined();
  }
  const ui = player();
  openOutEditor(ui);
  expect(ui.outEditor).toBeTruthy();
  expect(ui.renderEditor).toHaveBeenCalledOnce();
});

it("handles the editor's buttons itself and leaves the others to the screen", () => {
  const ui = player();
  expect(pressInOutEditor(ui, "toggle")).toBe(false);
  openOutEditor(ui);
  expect(pressInOutEditor(ui, "toggle")).toBe(true);
  expect(pressInOutEditor(ui, "save-match")).toBe(false);
  ui.editorAction = () => {
    throw Error("Maximum three copies of <b>.");
  };
  expect(pressInOutEditor(ui, "toggle")).toBe(true);
  expect(ui.dialog.mock.calls[0][1]).toContain("&lt;b&gt;");
});

it("closes with Back and when the duel ends", () => {
  const ui = player();
  for (const close of [
    () => pressInOutEditor(ui, "back"),
    () => closeOutEditor(ui),
  ]) {
    openOutEditor(ui);
    const layer = ui.outEditor;
    close();
    expect(layer.remove).toHaveBeenCalledOnce();
    expect(ui.outEditor).toBeNull();
  }
});

it("opens for the watching player of a Rotating 1v1 duel", () => {
  const ui = player({ isOut: () => false, spectating: true });
  expect(canEditWhileOut(ui)).toBe(true);
});

it("sends a surrender again until the player is out", async () => {
  // Loads the game's sound code, which needs a page.
  document.addEventListener = vi.fn();
  vi.stubGlobal("window", { addEventListener: vi.fn() });
  vi.stubGlobal(
    "Audio",
    class {
      addEventListener() {}
    },
  );
  const { surrenderOnslaughtDuel } =
    await import("../../android/web/src/onslaught/onslaught-client.js");
  vi.useFakeTimers();
  const sent = [],
    ui = player({
      alive: true,
      room: { phase: "duel", game: 3 },
      isOut: () => sent.length === 3,
      hubSend: (frame) => sent.push(frame),
    });
  surrenderOnslaughtDuel(ui, 3);
  vi.advanceTimersByTime(60000);
  expect(sent).toEqual(Array(3).fill({ t: "surrender", game: 3 }));
  // A surrender meant for a duel that is over must not count for the next one.
  sent.length = 0;
  surrenderOnslaughtDuel(ui, 2);
  expect(sent).toEqual([]);
  vi.useRealTimers();
});

it("plays no duel music between the duels of an online room", () => {
  expect(roomTrack("shopping")).toBe("shop");
  expect(roomTrack("picking")).toBe("draft");
  for (const phase of ["midpoint", "decided", "paused", undefined])
    expect(roomTrack(phase)).toBe("characters");
});
