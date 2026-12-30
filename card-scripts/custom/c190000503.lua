-- Hourfae Carousel Knight: if this card destroys a monster by battle, you can reverse the turn order at the end of
-- this turn. (Draft Onslaught only)
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e1:SetCode(EVENT_BATTLE_DESTROYING)
	e1:SetCondition(aux.bdcon)
	e1:SetTarget(s.target)
	e1:SetOperation(s.operation)
	c:RegisterEffect(e1)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return aux.OnslaughtCanReverse(tp) end
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	aux.OnslaughtReverse(e,tp)
end
