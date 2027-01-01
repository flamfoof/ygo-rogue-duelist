-- Cuckoo in the Wrong Nest: Special Summon it from your hand to your opponent's field in Defense Position, once per
-- turn. In the End Phase of a controller who is not its owner, its owner draws 1 card; the third time it is destroyed.
local s,id=GetID()
local LAST_DRAW=3
-- The engine's number for the owner of a card while that player sits out (three players).
local SITTING_OUT=4
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetType(EFFECT_TYPE_FIELD)
	e1:SetCode(EFFECT_SPSUMMON_PROC)
	e1:SetProperty(EFFECT_FLAG_UNCOPYABLE+EFFECT_FLAG_SPSUM_PARAM)
	e1:SetRange(LOCATION_HAND)
	e1:SetTargetRange(POS_FACEUP_DEFENSE,1)
	e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)
	e1:SetCondition(s.spcon)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_DRAW+CATEGORY_DESTROY)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetRange(LOCATION_MZONE)
	e2:SetCountLimit(1)
	e2:SetCondition(function(e,tp) return Duel.IsTurnPlayer(tp) and e:GetHandler():GetOwner()~=tp end)
	e2:SetTarget(s.target)
	e2:SetOperation(s.operation)
	c:RegisterEffect(e2)
end
s.listed_names={id}
function s.spcon(e,c)
	if c==nil then return true end
	local tp=c:GetControler()
	return Duel.GetLocationCount(1-tp,LOCATION_MZONE,tp)>0
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	local c=e:GetHandler()
	if c:GetOwner()~=SITTING_OUT then Duel.SetOperationInfo(0,CATEGORY_DRAW,nil,0,c:GetOwner(),1) end
	if s.draws(c)+1>=LAST_DRAW then Duel.SetOperationInfo(0,CATEGORY_DESTROY,c,1,0,0) end
end
-- How many times its owner has drawn since it came to the field.
function s.draws(c)
	return c:GetFlagEffectLabel(id) or 0
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	s.ownerdraws(c:GetOwner())
	if not c:IsRelateToEffect(e) or c:IsFacedown() then return end
	local draws=s.draws(c)+1
	c:ResetFlagEffect(id)
	c:RegisterFlagEffect(id,RESET_EVENT|RESETS_STANDARD,0,1,draws)
	c:SetTurnCounter(draws)
	if draws>=LAST_DRAW then Duel.Destroy(c,REASON_EFFECT) end
end
function s.ownerdraws(owner)
	if owner~=SITTING_OUT then
		Duel.Draw(owner,1,REASON_EFFECT)
	elseif aux.OnslaughtSeat then
		aux.OnslaughtSeatDraws(aux.OnslaughtSeat(SITTING_OUT))
	end
end
