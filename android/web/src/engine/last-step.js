// A relic step that comes after everything else in the End Phase (Sacrifices Must Be Made; user, 2026-12-30). The core lists
// it in one forced window with the cards that player could still activate, and relic steps without a card go first. So the
// step leaves the window: the player sees a normal one, and passing it lets the step happen. Loaded by engine.js.
import {
  OcgMessageType as M,
  OcgResponseType as R,
} from "../../vendor/package/dist/index.js";

// The step's effect description, written by relics_dec26.py (LAST_STEP_DESC).
const LAST_STEP_DESC = "1960020000";

const isLastStep = (choice) =>
  String(choice?.description ?? "") === LAST_STEP_DESC;
const isRelicStep = (choice) =>
  !Number(choice?.code) && !Number(choice?.location);

/** The prompt without the last step, whose place in the core's list is kept as `lastStep`; any other prompt unchanged. */
export function withoutLastStep(prompt) {
  if (prompt.type !== M.SELECT_CHAIN) return prompt;
  const lastStep = prompt.selects.findIndex(isLastStep);
  if (lastStep < 0 || prompt.selects.length === 1) return prompt;
  const selects = prompt.selects.filter((_, index) => index !== lastStep);
  // Another relic's step still has to happen before it.
  return { ...prompt, selects, forced: selects.some(isRelicStep), lastStep };
}

/** The answer in the core's own numbering: a pass is the last step, and the cards after its place move up by one. */
export function coreAnswer(prompt, response) {
  const lastStep = prompt?.lastStep;
  if (lastStep === undefined || response?.type !== R.SELECT_CHAIN)
    return response;
  const index = response.index ?? null;
  if (index === null) return { ...response, index: lastStep };
  return { ...response, index: index >= lastStep ? index + 1 : index };
}
