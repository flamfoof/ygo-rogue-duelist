-- Midnight Festival: Goldfish Scoop: draw 1 card, then keep rolling a die to draw 1 more each time. A 2 discards every
-- card drawn this way and stops; a 1 also discards 1 more card.
local s,id=GetID()
local NET_TEARS=2
local FALL_IN=1
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_DRAW+CATEGORY_DICE+CATEGORY_HANDES)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.roll_dice=true
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsPlayerCanDraw(tp,1) end
	Duel.SetOperationInfo(0,CATEGORY_DRAW,nil,0,tp,1)
end
-- Draws 1 card and adds it to `drawn`. Returns false if nothing was drawn.
function s.scoop(tp,drawn)
	if Duel.Draw(tp,1,REASON_EFFECT)==0 then return false end
	drawn:Merge(Duel.GetOperatedGroup())
	return true
end
function s.canscoop(tp)
	return Duel.GetFieldGroupCount(tp,LOCATION_DECK,0)>0 and Duel.IsPlayerCanDraw(tp,1)
end
function s.lose(tp,drawn,roll)
	local lost=Duel.GetFieldGroup(tp,LOCATION_HAND,0):Filter(function(c) return drawn:IsContains(c) end,nil)
	if roll==FALL_IN then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DISCARD)
		lost:Merge(Duel.SelectMatchingCard(tp,nil,tp,LOCATION_HAND,0,1,1,lost))
	end
	Duel.SendtoGrave(lost,REASON_EFFECT|REASON_DISCARD)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local drawn=Group.CreateGroup()
	if not s.scoop(tp,drawn) then return end
	while s.canscoop(tp) and Duel.SelectYesNo(tp,aux.Stringid(id,0)) do
		local roll=Duel.TossDice(tp,1)
		if roll<=NET_TEARS then return s.lose(tp,drawn,roll) end
		if not s.scoop(tp,drawn) then return end
	end
end
