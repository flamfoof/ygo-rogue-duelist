-- Midnight Festival: Grand Finale: banish all other "Midnight Festival" cards from your GY and inflict 500 damage to
-- your opponent for each.
local s,id=GetID()
local SET_MIDNIGHT_FESTIVAL=0xf50
local DAMAGE_PER_CARD=500
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_REMOVE+CATEGORY_DAMAGE)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.listed_series={SET_MIDNIGHT_FESTIVAL}
function s.filter(c)
	return c:IsSetCard(SET_MIDNIGHT_FESTIVAL) and c:IsAbleToRemove()
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	local g=Duel.GetMatchingGroup(s.filter,tp,LOCATION_GRAVE,0,e:GetHandler())
	if chk==0 then return #g>0 end
	Duel.SetOperationInfo(0,CATEGORY_REMOVE,g,#g,tp,LOCATION_GRAVE)
	Duel.SetOperationInfo(0,CATEGORY_DAMAGE,nil,0,1-tp,#g*DAMAGE_PER_CARD)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local g=Duel.GetMatchingGroup(aux.NecroValleyFilter(s.filter),tp,LOCATION_GRAVE,0,e:GetHandler())
	if #g==0 then return end
	local banished=Duel.Remove(g,POS_FACEUP,REASON_EFFECT)
	if banished>0 then Duel.Damage(1-tp,banished*DAMAGE_PER_CARD,REASON_EFFECT) end
end
