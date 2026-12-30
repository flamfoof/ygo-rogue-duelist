-- Slow Bell of the Hourfae: starts with 3 Hour Counters and loses 1 at the end of each turn its controller is on the
-- board. When the last one goes, it is destroyed and the turn order is reversed. Once per turn the turn player can
-- pay 500 LP to add or remove 1 counter. (Draft Onslaught only)
local s,id=GetID()
local COUNTER_HOUR=0x3e0
local FIRST_COUNTERS=3
local PRICE=500
function s.initial_effect(c)
	c:EnableCounterPermit(COUNTER_HOUR)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_COUNTER)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCountLimit(1)
	e2:SetOperation(s.tick)
	c:RegisterEffect(e2)
	-- The turn player may be either player.
	local e3=Effect.CreateEffect(c)
	e3:SetDescription(aux.Stringid(id,1))
	e3:SetCategory(CATEGORY_COUNTER)
	e3:SetType(EFFECT_TYPE_IGNITION)
	e3:SetProperty(EFFECT_FLAG_BOTH_SIDE)
	e3:SetRange(LOCATION_SZONE)
	e3:SetCountLimit(1)
	e3:SetCost(s.cost)
	e3:SetTarget(s.target)
	e3:SetOperation(s.push)
	c:RegisterEffect(e3)
end
s.counter_place_list={COUNTER_HOUR}
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) then c:AddCounter(COUNTER_HOUR,FIRST_COUNTERS) end
end
function s.remove(e,tp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) or c:GetCounter(COUNTER_HOUR)==0 then return end
	c:RemoveCounter(tp,COUNTER_HOUR,1,REASON_EFFECT)
	if c:GetCounter(COUNTER_HOUR)>0 then return end
	local user=c:GetControler()
	Duel.Destroy(c,REASON_EFFECT)
	aux.OnslaughtReverse(e,user)
end
function s.tick(e,tp,eg,ep,ev,re,r,rp)
	s.remove(e,tp)
end
function s.cost(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.CheckLPCost(tp,PRICE) end
	Duel.PayLPCost(tp,PRICE)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return e:GetHandler():GetCounter(COUNTER_HOUR)>0 end
	e:SetLabel(Duel.SelectOption(tp,aux.Stringid(id,2),aux.Stringid(id,3)))
end
function s.push(e,tp,eg,ep,ev,re,r,rp)
	if e:GetLabel()==1 then return s.remove(e,tp) end
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) then c:AddCounter(COUNTER_HOUR,1) end
end
