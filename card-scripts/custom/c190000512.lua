-- Changeling Delivery: Special Summon 1 "Changeling Token" to your opponent's field in Defense Position. What the
-- Token does is its own script (c190000513.lua). (Draft Onslaught only)
local s,id=GetID()
local TOKEN=190000513
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.listed_names={TOKEN}
function s.possible(tp)
	return Duel.GetLocationCount(1-tp,LOCATION_MZONE,tp)>0
		and Duel.IsPlayerCanSpecialSummonMonster(tp,TOKEN,0,TYPE_MONSTER|TYPE_EFFECT|TYPE_TOKEN,0,0,1,
			RACE_MACHINE,ATTRIBUTE_FIRE,POS_FACEUP_DEFENSE,1-tp)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return s.possible(tp) end
	Duel.SetOperationInfo(0,CATEGORY_TOKEN,nil,1,0,0)
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,1-tp,0)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	if not s.possible(tp) then return end
	Duel.SpecialSummon(Duel.CreateToken(tp,TOKEN),0,tp,1-tp,false,false,POS_FACEUP_DEFENSE)
end
