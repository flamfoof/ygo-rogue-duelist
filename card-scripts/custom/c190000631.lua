-- Midnight Festival: No Ticket, No Entry: when your opponent activates a Spell or Trap Card, they can pay 1000 LP and
-- you gain 1000 LP. If they do not, the activation is negated and the card goes to the GY without being destroyed.
local s,id=GetID()
local TICKET_PRICE=1000
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_NEGATE+CATEGORY_RECOVER)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_CHAINING)
	e1:SetCondition(s.condition)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.condition(e,tp,eg,ep,ev,re,r,rp)
	return rp==1-tp and re:IsHasType(EFFECT_TYPE_ACTIVATE) and Duel.IsChainNegatable(ev)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_NEGATE,eg,1,0,0)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	if Duel.CheckLPCost(1-tp,TICKET_PRICE) and Duel.SelectYesNo(1-tp,aux.Stringid(id,0)) then
		Duel.PayLPCost(1-tp,TICKET_PRICE)
		Duel.Recover(tp,TICKET_PRICE,REASON_EFFECT)
	else
		Duel.NegateActivation(ev)
	end
end
