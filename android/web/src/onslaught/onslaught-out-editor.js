// The deck editor for a player who is out of a Draft Onslaught duel, or who watches a duel of a Rotating 1v1 room: a
// layer over the duel, which keeps running below it. Changes stay on this device until the usual deck building
// (DraftUI.saveDeck). In Draft Onslaught the layer closes itself once the duel has a result, so the player sees how it
// ended; in a Rotating 1v1 room it stays until the player duels again or the cycle is over (DraftUI.accept). draft-ui.js (DraftUI, `ui` here) draws the editor into ui.outEditor.
import { esc } from "../survey/survey-common.js";

const EDITOR_ID = "onslaught-out-editor";

export const canEditWhileOut = (ui) =>
  !!ui.duelist?.pool &&
  (ui.spectating || (!ui.game?.finished && ui.isOut(ui.seat)));

// For a player who can edit now: something to do until they play again.
export const editButton = (ui) =>
  canEditWhileOut(ui)
    ? '<button type="button" class="primary" data-onslaught-edit>Edit deck</button>'
    : "";

export function openOutEditor(ui) {
  if (ui.outEditor || !canEditWhileOut(ui)) return;
  ui.outEditor = document.createElement("div");
  ui.outEditor.id = EDITOR_ID;
  document.body.append(ui.outEditor);
  ui.startEditor();
  ui.renderEditor();
}

export function closeOutEditor(ui) {
  if (!ui.outEditor) return;
  ui.outEditor.remove();
  ui.outEditor = null;
  // Its "Deselect all?" question must not outlive it.
  document
    .querySelector('dialog[open]:has([data-collector="deselect-all-confirm"])')
    ?.close();
}

// Handles a button of the editor at once: the action queue waits for the duel's animations. False for other buttons.
export function pressInOutEditor(ui, action, element) {
  if (!ui.outEditor) return false;
  if (["back", "home"].includes(action) && ui.outEditor.contains(element)) {
    closeOutEditor(ui);
    return true;
  }
  try {
    return ui.editorAction(action, element);
  } catch (error) {
    ui.dialog("Draft Duels", `<p>${esc(error.message)}</p>`);
    return true;
  }
}
