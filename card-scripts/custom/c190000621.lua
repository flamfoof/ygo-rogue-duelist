-- Do-Over!: both players' LP become what they were at the start of this turn.
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(TIMING_END_PHASE,TIMING_BATTLE_END|TIMING_END_PHASE)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
	-- s[p] = the LP of side p when this turn started. Nobody changes sides during a turn.
	aux.GlobalCheck(s,function()
		local ge1=Effect.CreateEffect(c)
		ge1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		ge1:SetCode(EVENT_PHASE_START+PHASE_DRAW)
		ge1:SetOperation(s.record)
		Duel.RegisterEffect(ge1,0)
	end)
end
function s.record()
	for p=0,1 do s[p]=Duel.GetLP(p) end
end
-- Nothing is recorded yet in the turn a copy of this card first enters a duel.
function s.changed(p)
	return s[p]~=nil and Duel.GetLP(p)~=s[p]
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return s.changed(0) or s.changed(1) end
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	for p=0,1 do
		if s.changed(p) then Duel.SetLP(p,s[p]) end
	end
end
