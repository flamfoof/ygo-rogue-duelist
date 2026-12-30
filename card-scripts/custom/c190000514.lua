-- Thorn Crown Nobody Wants: at the end of its controller's turn their opponent takes control of it and it gets 1
-- Weight Counter. At 5 counters it is destroyed and its controller loses 2000 LP. It cannot be Tributed or used as
-- material. (Draft Onslaught only)
local s,id=GetID()
local COUNTER_WEIGHT=0x3e2
local LAST_WEIGHT=5
local LP_LOSS=2000
function s.initial_effect(c)
	c:EnableCounterPermit(COUNTER_WEIGHT)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_CONTROL)
	e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e1:SetCode(EVENT_PHASE+PHASE_END)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCountLimit(1)
	e1:SetCondition(function(e,tp) return Duel.IsTurnPlayer(tp) end)
	e1:SetTarget(s.target)
	e1:SetOperation(s.pass)
	c:RegisterEffect(e1)
	for _,code in ipairs{EFFECT_UNRELEASABLE_SUM,EFFECT_UNRELEASABLE_NONSUM,EFFECT_CANNOT_BE_FUSION_MATERIAL} do
		local e2=Effect.CreateEffect(c)
		e2:SetType(EFFECT_TYPE_SINGLE)
		e2:SetProperty(EFFECT_FLAG_SINGLE_RANGE+EFFECT_FLAG_CANNOT_DISABLE)
		e2:SetRange(LOCATION_MZONE)
		e2:SetCode(code)
		e2:SetValue(1)
		c:RegisterEffect(e2)
	end
end
s.counter_place_list={COUNTER_WEIGHT}
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_CONTROL,e:GetHandler(),1,0,0)
end
function s.pass(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) then return end
	-- With no room on the other side it stays, and still gets heavier.
	if c:IsControlerCanBeChanged() then Duel.GetControl(c,1-tp) end
	c:AddCounter(COUNTER_WEIGHT,1)
	if c:GetCounter(COUNTER_WEIGHT)<LAST_WEIGHT then return end
	local holder=c:GetControler()
	if Duel.Destroy(c,REASON_EFFECT)>0 then
		Duel.SetLP(holder,math.max(0,Duel.GetLP(holder)-LP_LOSS))
	end
end
