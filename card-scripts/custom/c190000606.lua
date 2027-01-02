-- Grandmother Midnight may catch every other monster that attacked this turn.
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_COIN+CATEGORY_DESTROY)
	e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e1:SetCode(EVENT_PHASE+PHASE_BATTLE)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCountLimit(1)
	e1:SetCondition(function(e,tp) return #s.attackers(e,tp)>0 end)
	e1:SetTarget(s.target)
	e1:SetOperation(s.turnaround)
	c:RegisterEffect(e1)
end
function s.attackers(e,tp)
	return Duel.GetMatchingGroup(function(c) return c:GetAttackedCount()>0 end,
		tp,LOCATION_MZONE,LOCATION_MZONE,e:GetHandler())
end
-- Names the toss, so that cards which answer a coin toss (Lucky Chance) see it.
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_COIN,nil,0,tp,1)
end
function s.turnaround(e,tp)
	if Duel.TossCoin(tp,1)==COIN_HEADS then Duel.Destroy(s.attackers(e,tp),REASON_EFFECT) end
end
