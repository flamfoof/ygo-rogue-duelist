-- The Midnight Festival Continues!: once per turn, in the End Phase, add any number of "Midnight Festival" Spells with
-- different names from your GY to your hand. The first is free, each other one costs 500 LP.
local s,id=GetID()
local SET_MIDNIGHT_FESTIVAL=0xf50
local PRICE=500
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_TOHAND)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_O)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCountLimit(1)
	e2:SetTarget(s.target)
	e2:SetOperation(s.operation)
	c:RegisterEffect(e2)
end
s.listed_series={SET_MIDNIGHT_FESTIVAL}
s.listed_names={id}
function s.filter(c)
	return c:IsSetCard(SET_MIDNIGHT_FESTIVAL) and c:IsSpell() and not c:IsCode(id) and c:IsAbleToHand()
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsExistingMatchingCard(s.filter,tp,LOCATION_GRAVE,0,1,nil) end
	Duel.SetOperationInfo(0,CATEGORY_TOHAND,nil,1,tp,LOCATION_GRAVE)
end
-- The free card and as many others as can be paid for with at least 1 LP left.
function s.affordable(tp)
	return 1+math.max(0,Duel.GetLP(tp)-1)//PRICE
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	if not e:GetHandler():IsRelateToEffect(e) then return end
	local g=Duel.GetMatchingGroup(aux.NecroValleyFilter(s.filter),tp,LOCATION_GRAVE,0,nil)
	if #g==0 then return end
	local most=math.min(#g,s.affordable(tp))
	local chosen=aux.SelectUnselectGroup(g,e,tp,1,most,aux.dncheck,1,tp,aux.Stringid(id,1))
	if #chosen==0 then return end
	if #chosen>1 then Duel.PayLPCost(tp,PRICE*(#chosen-1)) end
	Duel.SendtoHand(chosen,nil,REASON_EFFECT)
	Duel.ConfirmCards(1-tp,chosen)
end
