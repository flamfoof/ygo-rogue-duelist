-- Finders Keepers: when a card is sent to your opponent's GY, add 1 of the cards just sent there to your hand, except a
-- Fusion Monster.
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_TOHAND)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetProperty(EFFECT_FLAG_DAMAGE_STEP)
	e1:SetCode(EVENT_TO_GRAVE)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
-- The GY of a player who sits out belongs to neither side, so its cards never match.
function s.filter(c,tp)
	return c:IsLocation(LOCATION_GRAVE) and c:IsControler(1-tp) and not c:IsType(TYPE_FUSION) and c:IsAbleToHand()
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	local g=eg:Filter(s.filter,nil,tp)
	if chk==0 then return #g>0 end
	-- Remembers which cards were just sent there; the choice is made when this resolves.
	Duel.SetTargetCard(g)
	Duel.SetOperationInfo(0,CATEGORY_TOHAND,g,1,0,0)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local g=Duel.GetTargetCards(e):Filter(s.filter,nil,tp)
	if #g==0 then return end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_ATOHAND)
	Duel.SendtoHand(g:Select(tp,1,1,nil),tp,REASON_EFFECT)
end
