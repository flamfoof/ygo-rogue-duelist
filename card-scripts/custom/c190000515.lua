-- Midnight Fairy Bargain: when your opponent declares an attack, they choose one: end the Battle Phase and both of you
-- draw 1 card, or the attack continues and the turn order is reversed at the end of this turn. (Draft Onslaught only)
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_DRAW)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_ATTACK_ANNOUNCE)
	e1:SetCondition(s.condition)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.condition(e,tp,eg,ep,ev,re,r,rp)
	return Duel.IsTurnPlayer(1-tp)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return aux.OnslaughtCanReverse(tp) end
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	if Duel.SelectOption(1-tp,aux.Stringid(id,0),aux.Stringid(id,1))==1 then
		return aux.OnslaughtReverse(e,tp)
	end
	Duel.NegateAttack()
	Duel.SkipPhase(1-tp,PHASE_BATTLE,RESET_PHASE|PHASE_BATTLE_STEP,1)
	Duel.Draw(tp,1,REASON_EFFECT)
	Duel.Draw(1-tp,1,REASON_EFFECT)
end
