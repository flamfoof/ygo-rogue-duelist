-- Midnight Festival: Ghost Train: each player Special Summons 1 monster from the other player's GY to their own field.
-- The user chooses first; both monsters arrive together.
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.filter(c,e,p)
	return c:IsMonster() and c:IsCanBeSpecialSummoned(e,0,p,false,false)
end
-- Whether player p has room and a monster to take from the other GY.
function s.canride(e,p)
	return Duel.GetLocationCount(p,LOCATION_MZONE,p)>0
		and Duel.IsExistingMatchingCard(aux.NecroValleyFilter(s.filter),p,0,LOCATION_GRAVE,1,nil,e,p)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return s.canride(e,tp) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,PLAYER_ALL,LOCATION_GRAVE)
end
function s.choose(e,p)
	if not s.canride(e,p) then return nil end
	Duel.Hint(HINT_SELECTMSG,p,HINTMSG_SPSUMMON)
	return Duel.SelectMatchingCard(p,aux.NecroValleyFilter(s.filter),p,0,LOCATION_GRAVE,1,1,nil,e,p):GetFirst()
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local mine=s.choose(e,tp)
	local theirs=s.choose(e,1-tp)
	if mine then Duel.SpecialSummonStep(mine,0,tp,tp,false,false,POS_FACEUP) end
	if theirs then Duel.SpecialSummonStep(theirs,0,1-tp,1-tp,false,false,POS_FACEUP) end
	Duel.SpecialSummonComplete()
end
