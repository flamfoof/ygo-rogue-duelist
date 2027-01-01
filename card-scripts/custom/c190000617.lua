-- Simon Says: give all monsters your opponent controls 1 order: face-up Defense Position, Attack Position, or no attacks
-- and no battle position changes this turn. Only orders that would change something are offered.
local s,id=GetID()
local ORDER_SIT,ORDER_STAND,ORDER_FREEZE=1,2,3
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_POSITION)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMING_BATTLE_START|TIMINGS_CHECK_MONSTER_E)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.sitfilter(c)
	return not c:IsPosition(POS_FACEUP_DEFENSE) and c:IsCanChangePosition()
end
function s.standfilter(c)
	return c:IsDefensePos() and c:IsCanChangePosition()
end
function s.freezefilter(c)
	return not (c:IsHasEffect(EFFECT_CANNOT_ATTACK) and c:IsHasEffect(EFFECT_CANNOT_CHANGE_POSITION))
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	local sit=Duel.IsExistingMatchingCard(s.sitfilter,tp,0,LOCATION_MZONE,1,nil)
	local stand=Duel.IsExistingMatchingCard(s.standfilter,tp,0,LOCATION_MZONE,1,nil)
	-- Monsters attack and move only in their controller's own turn, so freezing them in yours would do nothing.
	local freeze=Duel.IsTurnPlayer(1-tp) and Duel.IsExistingMatchingCard(s.freezefilter,tp,0,LOCATION_MZONE,1,nil)
	if chk==0 then return sit or stand or freeze end
	local order=Duel.SelectEffect(tp,
		{sit,aux.Stringid(id,ORDER_SIT-1)},
		{stand,aux.Stringid(id,ORDER_STAND-1)},
		{freeze,aux.Stringid(id,ORDER_FREEZE-1)})
	e:SetLabel(order)
	Duel.Hint(HINT_OPSELECTED,1-tp,aux.Stringid(id,order-1))
	if order~=ORDER_FREEZE then
		local g=Duel.GetMatchingGroup(order==ORDER_SIT and s.sitfilter or s.standfilter,tp,0,LOCATION_MZONE,nil)
		Duel.SetOperationInfo(0,CATEGORY_POSITION,g,#g,0,0)
	end
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local order=e:GetLabel()
	if order==ORDER_SIT then
		Duel.ChangePosition(Duel.GetMatchingGroup(s.sitfilter,tp,0,LOCATION_MZONE,nil),POS_FACEUP_DEFENSE)
	elseif order==ORDER_STAND then
		Duel.ChangePosition(Duel.GetMatchingGroup(s.standfilter,tp,0,LOCATION_MZONE,nil),POS_FACEUP_ATTACK)
	else
		s.freeze(e:GetHandler(),Duel.GetFieldGroup(tp,0,LOCATION_MZONE))
	end
end
function s.freeze(c,g)
	for tc in aux.Next(g) do
		for _,code in ipairs{EFFECT_CANNOT_ATTACK,EFFECT_CANNOT_CHANGE_POSITION} do
			local e1=Effect.CreateEffect(c)
			e1:SetType(EFFECT_TYPE_SINGLE)
			e1:SetProperty(EFFECT_FLAG_CANNOT_DISABLE)
			e1:SetCode(code)
			e1:SetReset(RESETS_STANDARD_PHASE_END)
			tc:RegisterEffect(e1)
		end
	end
end
