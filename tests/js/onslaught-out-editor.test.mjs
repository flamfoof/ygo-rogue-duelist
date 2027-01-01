// The deck editor of a player who is out of a three-player duel: who may open it, and what closes it.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
