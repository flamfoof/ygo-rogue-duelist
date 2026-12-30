-- Not Your Hour!: when the turn order would be reversed at the end of this turn, negate that, and if you do, draw 1
-- card. (Draft Onslaught only)
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_DRAW)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	-- The knight's reversal comes in the Damage Step, the bell's in the End Phase.
	e1:SetProperty(EFFECT_FLAG_DAMAGE_STEP+EFFECT_FLAG_DAMAGE_CAL)
	e1:SetCode(EVENT_REVERSAL_PENDING)
	e1:SetCondition(s.condition)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.condition(e,tp,eg,ep,ev,re,r,rp)
	return aux.OnslaughtReversalPending()
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_DRAW,nil,0,tp,1)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	if not aux.OnslaughtReversalPending() then return end
	aux.OnslaughtStopReversal()
	Duel.Draw(tp,1,REASON_EFFECT)
end
