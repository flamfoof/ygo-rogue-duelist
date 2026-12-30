// Cards whose numbers change for three players: their official scripts, rewritten as the engine reads them.

// Set by the driver before each turn to the turns a counting card needs if it is used now.
export const COUNTDOWN_GLOBAL = "ONSLAUGHT_COUNTDOWN";

// Final Countdown keeps the number it was activated with in its effect's label, which the official script leaves at 0.
const CARD_CHANGES = {
  "c95308449.lua": [
    ["e1:SetLabel(0)", `e1:SetLabel(${COUNTDOWN_GLOBAL})`],
    [
      "e1:SetReset(RESET_PHASE|PHASE_END,21)",
      `e1:SetReset(RESET_PHASE|PHASE_END,${COUNTDOWN_GLOBAL}+1)`,
    ],
    [
      "e2:SetReset(RESET_PHASE|PHASE_END,21)",
      `e2:SetReset(RESET_PHASE|PHASE_END,${COUNTDOWN_GLOBAL}+1)`,
    ],
    ["if ct==20 then\n\t\tif re", "if ct==e:GetLabel() then\n\t\tif re"],
    ["if ct==20 then\n\t\t\tt[p]", "if ct==te:GetLabel() then\n\t\t\tt[p]"],
  ],
};

// The script the engine should run for `name`. Throws if an upstream update moved the text being changed.
export function onslaughtScript(name, source) {
  return (CARD_CHANGES[name] ?? []).reduce(
    (script, [from, to]) => {
      if (!script.includes(from))
        throw new Error(`${name} no longer contains "${from}"`);
      return script.replace(from, to);
    },
    source.replaceAll("\r\n", "\n"),
  );
}
