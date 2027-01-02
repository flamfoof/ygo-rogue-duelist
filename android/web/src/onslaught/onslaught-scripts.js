// Cards that need a change for three or four players: their official scripts, rewritten as the engine reads them.

import { lpCapRules } from "../engine/lp-cap.js";

// Set by the driver before each turn to the turns a counting card needs if it is used now.
export const COUNTDOWN_GLOBAL = "ONSLAUGHT_COUNTDOWN";

// Which seat is on each engine side, per turn, and which one is the turn player (actor). A side changes hands as the players rotate, so a script that remembers
// something about a player past the turn must file it under the seat.
export const SEATS_GLOBAL = "ONSLAUGHT_SEATS";
// The flag a card carries to name the seat it was used on (a number no card code reaches).
const USED_ON_FLAG = 902000000;
export const seatRules = `
${SEATS_GLOBAL}={}
-- Cards can act on the opening hands, before turn 1: its players already sit there.
function Auxiliary.OnslaughtSeat(p) return ${SEATS_GLOBAL}[math.max(Duel.GetTurnCount(),1)][p+1] end
-- The seat's last turn as turn player before this one, 0 for none.
function Auxiliary.OnslaughtPreviousTurn(seat)
	for turn=Duel.GetTurnCount()-1,1,-1 do
		if ${SEATS_GLOBAL}[turn].actor==seat then return turn end
	end
	return 0
end
function Auxiliary.OnslaughtUseOn(c,p)
	c:RegisterFlagEffect(${USED_ON_FLAG},RESET_EVENT|RESETS_STANDARD,0,1,Auxiliary.OnslaughtSeat(p))
end
function Auxiliary.OnslaughtIsUsedOn(c,p)
	return c:GetFlagEffectLabel(${USED_ON_FLAG})==Auxiliary.OnslaughtSeat(p)
end`;

// The Life Point cap locks whoever reached it: the player, not the side the next one takes over.
export const seatLpCapRules = lpCapRules.replaceAll(
  "locked[p]",
  "locked[Auxiliary.OnslaughtSeat(p)]",
);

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

// A card used on one player's monster keeps dealing with that player, not with whoever its user faces now (user,
// 2026-12-30). The card notes the seat when it is used, and acts only in that player's turns.
const NOTE_TARGET_PLAYER = (place) => [
  place,
  `Auxiliary.OnslaughtUseOn(e:GetHandler(),1-tp)\n\t${place}`,
];
const ONLY_THAT_PLAYER = (condition) => [
  `function s.${condition}(e,tp,eg,ep,ev,re,r,rp)\n\treturn Duel.IsTurnPlayer(1-tp)`,
  `function s.${condition}(e,tp,eg,ep,ev,re,r,rp)\n\treturn Duel.IsTurnPlayer(1-tp) and Auxiliary.OnslaughtIsUsedOn(e:GetHandler(),1-tp)`,
];

// Blast Sphere goes off in the Standby Phase of the equipped monster's controller's own next turn, even while the
// player who set it sits out. A sitting-out card's effects sleep, so the wait is a duel-wide effect instead.
const BLAST_SPHERE_WAIT = `local seat=Auxiliary.OnslaughtSeat(tc:GetControler())
	local turn=Duel.GetTurnCount()
	local e2=Effect.CreateEffect(c)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e2:SetCode(EVENT_PHASE|PHASE_STANDBY)
	e2:SetCountLimit(1)
	e2:SetCondition(function()
		return Duel.GetTurnCount()>turn and Auxiliary.OnslaughtSeat(Duel.GetTurnPlayer())==seat
	end)
	e2:SetOperation(function(e)
		if c:GetEquipTarget()==tc and tc:IsFaceup() then
			local atk=tc:GetAttack()
			local player=Duel.GetTurnPlayer()
			Duel.Hint(HINT_CARD,0,id)
			if Duel.Destroy(tc,REASON_EFFECT)>0 then Duel.Damage(player,atk,REASON_EFFECT) end
		end
		e:Reset()
	end)
	Debug.SetGlobalScope(true)
	Duel.RegisterEffect(e2,0)
	Debug.SetGlobalScope(false)
end
`;

// Each entry is [upstream text, replacement]; a function gets the script and returns the pair.
const CARD_CHANGES = {
  // Snatch Steal and Falling Down note the player when activated, Brain Jacker and Kiseitai when they are equipped.
  "c45986603.lua": [
    NOTE_TARGET_PLAYER("Duel.SetOperationInfo(0,CATEGORY_CONTROL,tc,1,0,0)"),
    ONLY_THAT_PLAYER("reccon"),
  ],
  "c32919136.lua": [
    [
      "if chk==0 then return true end\n\tDuel.SetOperationInfo(0,CATEGORY_CONTROL,tc,1,0,0)",
      "if chk==0 then return true end\n\tAuxiliary.OnslaughtUseOn(e:GetHandler(),1-tp)\n\tDuel.SetOperationInfo(0,CATEGORY_CONTROL,tc,1,0,0)",
    ],
    ONLY_THAT_PLAYER("damcon"),
  ],
  "c40267580.lua": [
    ["--Add Equip limit", "Auxiliary.OnslaughtUseOn(c,tc:GetControler())"],
    ONLY_THAT_PLAYER("reccon"),
  ],
  "c4266839.lua": [
    [
      "Duel.Equip(tp,c,tc)\n",
      "Duel.Equip(tp,c,tc)\n\tAuxiliary.OnslaughtUseOn(c,tc:GetControler())\n",
    ],
    ONLY_THAT_PLAYER("recon"),
  ],
  "c26302522.lua": [
    [
      /\t--Destroy and deal damage\n[\s\S]*?\nend\n(?=function s\.eqlimit)/g,
      BLAST_SPHERE_WAIT,
    ],
  ],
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
    ["s[3]={}", "s[3]={}\n\t\ts[4]={}\n\t\ts[5]={}"],
    [
      "s[p+2]={table.unpack(s[p])}",
      "s[Auxiliary.OnslaughtSeat(p)+2]={table.unpack(s[p])}",
    ],
    ["s[tp+2]", LAST_TURN_PAID],
  ],
  // Remove Brainwashing leaves alone a monster whose owner is sitting out (an owner above the two sides): the engine
  // would pass it between the sides forever.
  "c94739788.lua": [
    [
      "e2:SetTargetRange(LOCATION_MZONE,LOCATION_MZONE)",
      "e2:SetTargetRange(LOCATION_MZONE,LOCATION_MZONE)\n\te2:SetTarget(function(_,c) return c:GetOwner()<2 end)",
    ],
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
      const changed = script.replaceAll(from, () => to);
      if (changed === script)
        throw new Error(`${name} no longer contains ${from}`);
      return changed;
    },
    source.replaceAll("\r\n", "\n"),
  );
}
