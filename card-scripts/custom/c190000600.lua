-- What's the Time, Mister Wolf?: gets 6 Hour Counters when Summoned, and as many as a die shows in each of its
-- controller's Standby Phases. At 12 or more it loses them all and, until the end of the turn, its original ATK is
-- doubled and it can attack every opposing monster once.
local s,id=GetID()
local COUNTER_HOUR=0x3e0
local FIRST_COUNTERS=6
local DINNER_TIME=12
function s.initial_effect(c)
	c:EnableCounterPermit(COUNTER_HOUR)
	for _,code in ipairs{EVENT_SUMMON_SUCCESS,EVENT_FLIP_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS} do
		local e1=Effect.CreateEffect(c)
		e1:SetDescription(aux.Stringid(id,0))
		e1:SetCategory(CATEGORY_COUNTER)
		e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F)
		e1:SetProperty(EFFECT_FLAG_DAMAGE_STEP)
		e1:SetCode(code)
		e1:SetTarget(s.countertg)
		e1:SetOperation(s.counterop)
		c:RegisterEffect(e1)
	end
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_DICE+CATEGORY_COUNTER+CATEGORY_ATKCHANGE)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_STANDBY)
	e2:SetRange(LOCATION_MZONE)
	e2:SetCountLimit(1)
	e2:SetCondition(function(e,tp) return Duel.IsTurnPlayer(tp) end)
	e2:SetTarget(s.dicetg)
	e2:SetOperation(s.diceop)
	c:RegisterEffect(e2)
end
s.counter_place_list={COUNTER_HOUR}
s.roll_dice=true
function s.countertg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_COUNTER,e:GetHandler(),FIRST_COUNTERS,0,COUNTER_HOUR)
end
function s.counterop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if c:IsRelateToEffect(e) and c:IsFaceup() then c:AddCounter(COUNTER_HOUR,FIRST_COUNTERS) end
end
function s.dicetg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_DICE,nil,0,tp,1)
end
function s.diceop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	local roll=Duel.TossDice(tp,1)
	if not c:IsRelateToEffect(e) or c:IsFacedown() then return end
	c:AddCounter(COUNTER_HOUR,roll)
	local counters=c:GetCounter(COUNTER_HOUR)
	if counters<DINNER_TIME then return end
	c:RemoveCounter(tp,COUNTER_HOUR,counters,REASON_EFFECT)
	s.dinner(c)
end
function s.dinner(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_SET_BASE_ATTACK)
	e1:SetValue(c:GetBaseAttack()*2)
	e1:SetReset(RESETS_STANDARD_DISABLE_PHASE_END)
	c:RegisterEffect(e1)
	local e2=e1:Clone()
	e2:SetCode(EFFECT_ATTACK_ALL)
	e2:SetValue(1)
	c:RegisterEffect(e2)
end
