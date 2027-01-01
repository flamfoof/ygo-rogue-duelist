// The deck editor for a player who is out of a three-player duel: a layer over the duel, which keeps running below it.
// Changes stay on this device until the usual deck building (DraftUI.saveDeck). The layer closes itself once the duel
// has a result, so the player sees how it ended. draft-ui.js (DraftUI, `ui` here) draws the editor into ui.outEditor.
import { esc } from "../survey/survey-common.js";

const EDITOR_ID = "onslaught-out-editor";

export const canEditWhileOut = (ui) =>
  !!ui.duelist?.pool && !ui.game?.finished && ui.isOut(ui.seat);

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
