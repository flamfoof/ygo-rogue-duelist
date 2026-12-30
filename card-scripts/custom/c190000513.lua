-- Changeling Token: gets 1 Tick Counter in each of its controller's Standby Phases. At 2 counters it is destroyed, its
-- controller takes 500 damage and the turn order is reversed. It cannot be Tributed, and a player who destroys it by
-- battle draws 1 card. (Draft Onslaught only)
local s,id=GetID()
local COUNTER_TICK=0x3e1
local LAST_TICK=2
local DAMAGE=500
function s.initial_effect(c)
	c:EnableCounterPermit(COUNTER_TICK)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e1:SetCode(EVENT_PHASE+PHASE_STANDBY)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCountLimit(1)
	e1:SetCondition(function(e,tp) return Duel.IsTurnPlayer(tp) end)
	e1:SetOperation(s.tick)
	c:RegisterEffect(e1)
	for _,code in ipairs{EFFECT_UNRELEASABLE_SUM,EFFECT_UNRELEASABLE_NONSUM} do
		local e2=Effect.CreateEffect(c)
		e2:SetType(EFFECT_TYPE_SINGLE)
		e2:SetProperty(EFFECT_FLAG_SINGLE_RANGE+EFFECT_FLAG_CANNOT_DISABLE)
		e2:SetRange(LOCATION_MZONE)
		e2:SetCode(code)
		e2:SetValue(1)
		c:RegisterEffect(e2)
	end
	local e3=Effect.CreateEffect(c)
	e3:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_CONTINUOUS)
	e3:SetCode(EVENT_BATTLE_DESTROYED)
	e3:SetOperation(s.defused)
	c:RegisterEffect(e3)
end
s.counter_place_list={COUNTER_TICK}
function s.tick(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) then return end
	c:AddCounter(COUNTER_TICK,1)
	if c:GetCounter(COUNTER_TICK)<LAST_TICK then return end
	-- The player who sent it is the one whose card reverses.
	local sender=c:GetOwner()
	Duel.Destroy(c,REASON_EFFECT)
	Duel.Damage(tp,DAMAGE,REASON_EFFECT)
	aux.OnslaughtReverse(e,sender)
end
function s.defused(e,tp,eg,ep,ev,re,r,rp)
	Duel.Hint(HINT_CARD,0,id)
	Duel.Draw(e:GetHandler():GetReasonPlayer(),1,REASON_EFFECT)
end
