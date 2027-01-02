// Reversing the turn order from a card script. The Hourfae cards (assets/data/hourfae-cards.json,
// card-scripts/custom/c1900005xx.lua) ask for a reversal here, in the engine's Lua, and the driver (onslaught-duel.js)
// applies it to the turn rules. A reversal waits until the end of its turn and can still be stopped until then.
import { REVERSAL_PLAYERS, nextFight } from "./onslaught-turns.js";

// A script talks to the driver with Debug.Message lines that start like this.
const REQUEST = "[onslaught] ";

// Loaded before the Decks. The Auxiliary functions are what card scripts call; everything they remember about players
// is filed under the seat (Auxiliary.OnslaughtSeat, onslaught-scripts.js), because the sides change hands.
export const reversalRules = `
-- A reversal is now waiting for the end of the turn: the moment to stop it.
EVENT_REVERSAL_PENDING=EVENT_CUSTOM+190000500
-- The turn order was reversed, at the very end of a turn. ev = the seat whose next turn was moved back.
EVENT_ORDER_REVERSED=EVENT_CUSTOM+190000501
-- players (still in), seats (at the start), sitters (the engine's numbers of the players sitting out), nextSeat and
-- pending come from the driver (reversalState). reversals lists the turns that ended in a
-- reversal; owed counts the cards each seat draws when it is next on the board.
ONSLAUGHT_ORDER={players=${REVERSAL_PLAYERS},seats=${REVERSAL_PLAYERS},sitters={},nextSeat=1,pending=false,reversals={},owed={[0]=0,0,0,0}}

local function toggle()
	ONSLAUGHT_ORDER.pending=not ONSLAUGHT_ORDER.pending
	Debug.Message("${REQUEST}reverse")
end
-- With two players left a card that would reverse draws for its user instead.
function Auxiliary.OnslaughtCanReverse(tp)
	if ONSLAUGHT_ORDER.players<${REVERSAL_PLAYERS} then return Duel.IsPlayerCanDraw(tp,1) end
	return Duel.GetTurnCount()>=ONSLAUGHT_ORDER.seats
end
-- What "Reverse" does when it resolves. A second one in the same turn cancels the first.
function Auxiliary.OnslaughtReverse(e,tp)
	if ONSLAUGHT_ORDER.players<${REVERSAL_PLAYERS} then return Duel.Draw(tp,1,REASON_EFFECT) end
	if not Auxiliary.OnslaughtCanReverse(tp) then return end
	toggle()
	if ONSLAUGHT_ORDER.pending then
		Duel.RaiseEvent(e:GetHandler(),EVENT_REVERSAL_PENDING,e,REASON_EFFECT,tp,tp,0)
	end
end
function Auxiliary.OnslaughtReversalPending() return ONSLAUGHT_ORDER.pending end
function Auxiliary.OnslaughtStopReversal()
	if ONSLAUGHT_ORDER.pending then toggle() end
end
function Auxiliary.OnslaughtReversalCount() return #ONSLAUGHT_ORDER.reversals end
function Auxiliary.OnslaughtIsReversed() return #ONSLAUGHT_ORDER.reversals%2==1 end
-- The last turn that ended in a reversal, 0 for none.
function Auxiliary.OnslaughtLastReversal() return ONSLAUGHT_ORDER.reversals[#ONSLAUGHT_ORDER.reversals] or 0 end
function Auxiliary.OnslaughtHasSitter() return #ONSLAUGHT_ORDER.sitters>0 end
-- The seat draws 1 card, now or as soon as it is on the board.
function Auxiliary.OnslaughtSeatDraws(seat)
	for p=0,1 do
		if Auxiliary.OnslaughtSeat(p)==seat then return Duel.Draw(p,1,REASON_EFFECT) end
	end
	ONSLAUGHT_ORDER.owed[seat]=ONSLAUGHT_ORDER.owed[seat]+1
end
-- Takes LP from whoever sits out, two of them sharing it, never below \`least\`. The engine only lets a script touch the
-- two sides, so that player takes tp's place for a moment; the driver hears the new number.
function Auxiliary.OnslaughtHurtSitter(tp,amount,least)
	local share=amount//#ONSLAUGHT_ORDER.sitters
	for _,bench in ipairs(ONSLAUGHT_ORDER.sitters) do
		Debug.SwapBench(tp,bench)
		local lp=Duel.GetLP(tp)
		local left=math.max(lp-share,math.min(lp,least))
		Debug.SetPlayerInfo(tp,left,0,1)
		Debug.SwapBench(tp,bench)
		Debug.Message("${REQUEST}sitter-lp "..left.." "..bench)
	end
end`;

// Loaded once the duel has started, as rules of the duel itself (Debug.SetGlobalScope).
export const reversalWatchers = `
local e1=Effect.GlobalEffect()
e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
e1:SetCode(EVENT_TURN_END)
e1:SetOperation(function(e)
	local order=ONSLAUGHT_ORDER
	if order.players<${REVERSAL_PLAYERS} or not order.pending then return end
	order.pending=false
	table.insert(order.reversals,Duel.GetTurnCount())
	Duel.RaiseEvent(e:GetHandler(),EVENT_ORDER_REVERSED,e,0,0,0,order.nextSeat)
end)
Duel.RegisterEffect(e1,0)
local e2=Effect.GlobalEffect()
e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
e2:SetCode(EVENT_PHASE_START+PHASE_DRAW)
e2:SetOperation(function()
	for p=0,1 do
		local seat=Auxiliary.OnslaughtSeat(p)
		local owed=ONSLAUGHT_ORDER.owed[seat]
		if owed>0 then
			ONSLAUGHT_ORDER.owed[seat]=0
			Duel.Draw(p,owed,REASON_EFFECT)
		end
	end
end)
Duel.RegisterEffect(e2,0)`;

// The Lua that brings the scripts' copy up to date with the turn rules; `sitters` are the engine's numbers of the
// living players who sit out.
export function reversalState(game, sitters) {
  const players = game.alive.filter(Boolean).length;
  // Who goes next if nothing is reversed: the player a reversal moves back.
  const [nextSeat] = nextFight({ ...game, reversing: false });
  return `ONSLAUGHT_ORDER.players=${players}
ONSLAUGHT_ORDER.seats=${game.alive.length}
ONSLAUGHT_ORDER.sitters={${sitters.join(",")}}
ONSLAUGHT_ORDER.nextSeat=${nextSeat}
ONSLAUGHT_ORDER.pending=${game.reversing}`;
}

// What a Debug.Message line asks the driver for ({ kind, value, side }), or null when it is not a request.
export function reversalRequest(text) {
  const line = String(text);
  if (!line.startsWith(REQUEST)) return null;
  const [kind, value, side] = line.slice(REQUEST.length).split(" ");
  return { kind, value: Number(value), side: Number(side) };
}
