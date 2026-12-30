-- Fairy Ring Detour: Reverse the turn order at the end of this turn. (Draft Onslaught only; the Trap version of
-- Time Roulette Reversed, for the player being attacked.)
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMING_BATTLE_END|TIMING_END_PHASE)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return aux.OnslaughtCanReverse(tp) end
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	aux.OnslaughtReverse(e,tp)
end
