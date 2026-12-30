// Cards that need a change for three players: their official scripts, rewritten as the engine reads them.

// Set by the driver before each turn to the turns a counting card needs if it is used now.
export const COUNTDOWN_GLOBAL = "ONSLAUGHT_COUNTDOWN";

// Which seat is on each engine side, per turn. A side changes hands as the three rotate, so a script that remembers
// something about a player past the turn must file it under the seat.
export const SEATS_GLOBAL = "ONSLAUGHT_SEATS";
export const seatRules = `
${SEATS_GLOBAL}={}
function Auxiliary.OnslaughtSeat(p) return ${SEATS_GLOBAL}[Duel.GetTurnCount()][p+1] end`;

// Life Absorbing Machine heals from what its controller paid in their own last turn.
const LAST_TURN_PAID = "s[Auxiliary.OnslaughtSeat(tp)+2]";

// Final Countdown keeps the number it was activated with in its effect's label, which the official script leaves at 0.
// Steel Scorpion, Zone Eater and Swordsman from a Distant Land count End Phases for a monster they battled, in an
// effect the official script files under side 0. It counts while the card's own user is on the board.
const BATTLE_COUNTDOWN = [
  [
    "Duel.RegisterEffect(e3,0)",
    "Debug.SetGlobalScope(true)\n\tDuel.RegisterEffect(e3,0)\n\tDebug.SetGlobalScope(false)",
  ],
  [
    "function s.endop(e,tp,eg,ep,ev,re,r,rp)",
    "function s.endop(e,tp,eg,ep,ev,re,r,rp)\n\tif e:GetOwner():GetControler()>1 then return end",
  ],
];

const CARD_CHANGES = {
  "c13599884.lua": BATTLE_COUNTDOWN,
  "c85255550.lua": BATTLE_COUNTDOWN,
  // Nightmare Wheel hurts only the locked monster's controller, so not while they sit out or another player is faced.
  "c54704216.lua": [
    [
      "tp==Duel.GetTurnPlayer() and e:GetHandler():GetFirstCardTarget()~=nil",
      "tp==Duel.GetTurnPlayer() and e:GetHandler():GetFirstCardTarget()~=nil\n\t\tand e:GetHandler():GetFirstCardTarget():IsControler(1-tp)",
    ],
  ],
  "c86100785.lua": BATTLE_COUNTDOWN,
  "c14318794.lua": [
    ["s[3]={}", "s[3]={}\n\t\ts[4]={}"],
    [
      "s[p+2]={table.unpack(s[p])}",
      "s[Auxiliary.OnslaughtSeat(p)+2]={table.unpack(s[p])}",
    ],
    ["s[tp+2]", LAST_TURN_PAID],
  ],
  // Kunai with Chain may stay only on its controller's monster, whichever side that controller is on.
  "c37390589.lua": [
    ["_c:IsControler(tp) end", "_c:IsControler(_e:GetHandlerPlayer()) end"],
  ],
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
      return script.replaceAll(from, to);
    },
    source.replaceAll("\r\n", "\n"),
  );
}
