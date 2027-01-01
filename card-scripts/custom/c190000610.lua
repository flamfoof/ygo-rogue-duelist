-- Midnight Festival: Truth or Dare: your opponent, who must have a card in their hand, chooses. Truth: they reveal
-- their hand and you shuffle 1 card from it into the Deck. Dare: during their next turn every monster they control must
-- attack, if able, and cannot be changed to Defense Position.
local s,id=GetID()
local TRUTH=1
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_TODECK)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.GetFieldGroupCount(tp,0,LOCATION_HAND)>0 end
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local has_hand=Duel.GetFieldGroupCount(tp,0,LOCATION_HAND)>0
	Duel.Hint(HINT_SELECTMSG,1-tp,aux.Stringid(id,2))
	local choice=Duel.SelectEffect(1-tp,{has_hand,aux.Stringid(id,0)},{true,aux.Stringid(id,1)})
	if choice==TRUTH then s.truth(tp) else s.dare(e,1-tp) end
end
function s.truth(tp)
	local hand=Duel.GetFieldGroup(tp,0,LOCATION_HAND)
	Duel.ConfirmCards(tp,hand)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TODECK)
	local g=hand:FilterSelect(tp,Card.IsAbleToDeck,1,1,nil)
	if #g>0 then Duel.SendtoDeck(g,nil,SEQ_DECKSHUFFLE,REASON_EFFECT) end
	Duel.ShuffleHand(1-tp)
end
-- Registered for the dared player, so that in Draft Onslaught it follows them and pauses while they sit out.
function s.dare(e,dared)
	local turn=Duel.GetTurnCount()
	-- In the dared player's own turn, the next one is the turn after.
	local turns=Duel.IsTurnPlayer(dared) and 2 or 1
	local function register(code,target)
		local e1=Effect.CreateEffect(e:GetHandler())
		e1:SetType(EFFECT_TYPE_FIELD)
		e1:SetCode(code)
		e1:SetTargetRange(LOCATION_MZONE,0)
		e1:SetCondition(function(e) return Duel.GetTurnCount()>turn and Duel.IsTurnPlayer(e:GetHandlerPlayer()) end)
		if target then e1:SetTarget(target) end
		e1:SetReset(RESET_PHASE|PHASE_END|RESET_SELF_TURN,turns)
		Duel.RegisterEffect(e1,dared)
	end
	register(EFFECT_MUST_ATTACK)
	-- By hand and by card effects. A Defense Position monster can still be turned to attack.
	local function attacking(_,c) return c:IsAttackPos() end
	register(EFFECT_CANNOT_CHANGE_POSITION,attacking)
	register(EFFECT_CANNOT_CHANGE_POS_E,attacking)
end
