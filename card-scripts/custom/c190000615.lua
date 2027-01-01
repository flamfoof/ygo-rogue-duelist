-- Three-Legged Race ties two monsters together until either leaves the field.
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetProperty(EFFECT_FLAG_CARD_TARGET+EFFECT_FLAG_CONTINUOUS_TARGET)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.tie)
	c:RegisterEffect(e1)
	for _,code in ipairs{EFFECT_UNRELEASABLE_SUM,EFFECT_UNRELEASABLE_NONSUM} do
		local e2=Effect.CreateEffect(c)
		e2:SetType(EFFECT_TYPE_FIELD)
		e2:SetRange(LOCATION_SZONE)
		e2:SetCode(code)
		e2:SetProperty(EFFECT_FLAG_SET_AVAILABLE)
		e2:SetTargetRange(LOCATION_MZONE,LOCATION_MZONE)
		e2:SetTarget(aux.PersistentTargetFilter)
		e2:SetValue(1)
		c:RegisterEffect(e2)
	end
	local e3=Effect.CreateEffect(c)
	e3:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e3:SetRange(LOCATION_SZONE)
	e3:SetCode(EVENT_LEAVE_FIELD)
	e3:SetOperation(s.untie)
	c:RegisterEffect(e3)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return false end
	if chk==0 then return Duel.IsExistingTarget(Card.IsFaceup,tp,LOCATION_MZONE,0,1,nil)
		and Duel.IsExistingTarget(Card.IsFaceup,tp,0,LOCATION_MZONE,1,nil) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FACEUP)
	Duel.SelectTarget(tp,Card.IsFaceup,tp,LOCATION_MZONE,0,1,1,nil)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_FACEUP)
	Duel.SelectTarget(tp,Card.IsFaceup,tp,0,LOCATION_MZONE,1,1,nil)
end
function s.tie(e)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) then return end
	local g=Duel.GetTargetCards(e)
	if #g~=2 or not g:IsExists(Card.IsFaceup,2,nil) then
		Duel.Destroy(c,REASON_EFFECT)
		return
	end
	for tc in aux.Next(g) do c:SetCardTarget(tc) end
end
function s.untie(e,tp,eg)
	local c=e:GetHandler()
	local pair=c:GetCardTarget()
	local left=pair&eg
	if #left==0 then return end
	local destroy=Group.FromCards(c)
	if left:IsExists(Card.IsReason,1,nil,REASON_DESTROY) then destroy:Merge(pair-eg) end
	Duel.Destroy(destroy,REASON_EFFECT)
end
