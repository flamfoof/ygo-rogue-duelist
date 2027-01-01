-- Follow the Leader: once per turn, when your opponent Normal or Special Summons a face-up monster, you can pay 200 LP
-- for each of its Levels to Special Summon 1 monster with the same Level from your hand.
local s,id=GetID()
local LP_PER_LEVEL=200
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_O)
	e2:SetCode(EVENT_SUMMON_SUCCESS)
	e2:SetRange(LOCATION_SZONE)
	-- One use per turn, shared by the Normal Summon and the Special Summon version.
	e2:SetCountLimit(1,0,EFFECT_COUNT_CODE_SINGLE)
	e2:SetCost(s.cost)
	e2:SetTarget(s.target)
	e2:SetOperation(s.operation)
	c:RegisterEffect(e2)
	local e3=e2:Clone()
	e3:SetCode(EVENT_SPSUMMON_SUCCESS)
	c:RegisterEffect(e3)
end
function s.handfilter(c,e,tp,level)
	return c:IsLevel(level) and c:IsCanBeSpecialSummoned(e,0,tp,false,false)
end
-- The Levels just summoned that the player can pay for and match from the hand, each once.
function s.levels(e,tp,eg)
	local levels,seen={},{}
	for tc in aux.Next(eg) do
		local level=tc:GetLevel()
		if tc:IsFaceup() and tc:IsSummonPlayer(1-tp) and level>0 and not seen[level]
			and Duel.CheckLPCost(tp,level*LP_PER_LEVEL)
			and Duel.IsExistingMatchingCard(s.handfilter,tp,LOCATION_HAND,0,1,nil,e,tp,level) then
			seen[level]=true
			table.insert(levels,level)
		end
	end
	return levels
end
function s.cost(e,tp,eg,ep,ev,re,r,rp,chk)
	local levels=s.levels(e,tp,eg)
	if chk==0 then return #levels>0 end
	local level=levels[1]
	if #levels>1 then
		Duel.Hint(HINT_SELECTMSG,tp,aux.Stringid(id,1))
		level=Duel.AnnounceNumber(tp,table.unpack(levels))
	end
	Duel.PayLPCost(tp,level*LP_PER_LEVEL)
	e:SetLabel(level)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_HAND)
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	if not e:GetHandler():IsRelateToEffect(e) or Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local g=Duel.SelectMatchingCard(tp,s.handfilter,tp,LOCATION_HAND,0,1,1,nil,e,tp,e:GetLabel())
	if #g>0 then Duel.SpecialSummon(g,0,tp,tp,false,false,POS_FACEUP) end
end
