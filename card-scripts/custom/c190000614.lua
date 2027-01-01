-- Tug of War: the stronger field pulls the rope one step at each End Phase.
local s,id=GetID()
local COUNTER_ROPE=0x3e3
local START,FINISH=2,4
function s.initial_effect(c)
	c:EnableCounterPermit(COUNTER_ROPE)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetOperation(function(e) e:GetHandler():AddCounter(COUNTER_ROPE,START) end)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_CONTROL+CATEGORY_DESTROY)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCountLimit(1)
	e2:SetOperation(s.pull)
	c:RegisterEffect(e2)
end
function s.total(p)
	return Duel.GetMatchingGroup(Card.IsFaceup,p,LOCATION_MZONE,0,nil):GetSum(Card.GetAttack)
end
function s.pull(e,tp)
	local c=e:GetHandler()
	local diff=s.total(tp)-s.total(1-tp)
	if diff>0 then
		c:AddCounter(COUNTER_ROPE,1)
	elseif diff<0 then
		c:RemoveCounter(tp,COUNTER_ROPE,1,REASON_EFFECT)
	end
	local n=c:GetCounter(COUNTER_ROPE)
	if n>0 and n<FINISH then return end
	local winner=n==0 and 1-tp or tp
	if Duel.GetLocationCount(winner,LOCATION_MZONE)>0 and Duel.IsExistingMatchingCard(Card.IsControlerCanBeChanged,winner,0,LOCATION_MZONE,1,nil) then
		Duel.Hint(HINT_SELECTMSG,winner,HINTMSG_CONTROL)
		local g=Duel.SelectMatchingCard(winner,Card.IsControlerCanBeChanged,winner,0,LOCATION_MZONE,1,1,nil)
		Duel.GetControl(g,winner)
	end
	Duel.Destroy(c,REASON_EFFECT)
end
