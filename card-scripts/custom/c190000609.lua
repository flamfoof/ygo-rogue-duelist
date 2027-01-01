-- Midnight Festival: Rock, Paper, Scissors: both players secretly choose, then reveal; a tie counts as a win for the
-- user. The winner applies their choice. Rock: destroy all monsters the loser controls. Paper: draw 2 cards.
-- Scissors: the loser discards 2 random cards.
local s,id=GetID()
-- Duel.Hint(HINT_MESSAGE) numbers the client reads: hide a player's next answer, then show both.
local HINT_HIDE_ANSWER=4400000000001
local HINT_REVEAL_ANSWERS=4400000000002
-- In the order of the prompt texts. Each choice beats the one before it, and Rock beats Scissors.
local ROCK,PAPER,SCISSORS=0,1,2
local CHOICES=3
local CARDS=2
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_DESTROY+CATEGORY_DRAW+CATEGORY_HANDES)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.choose(p)
	Duel.Hint(HINT_MESSAGE,p,HINT_HIDE_ANSWER)
	Duel.Hint(HINT_SELECTMSG,p,aux.Stringid(id,3))
	return Duel.SelectOption(p,aux.Stringid(id,ROCK),aux.Stringid(id,PAPER),aux.Stringid(id,SCISSORS))
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local mine=s.choose(tp)
	local theirs=s.choose(1-tp)
	Duel.Hint(HINT_MESSAGE,tp,HINT_REVEAL_ANSWERS)
	local lost=(theirs-mine)%CHOICES==1
	local winner,choice=tp,mine
	if lost then winner,choice=1-tp,theirs end
	if choice==ROCK then
		Duel.Destroy(Duel.GetFieldGroup(winner,0,LOCATION_MZONE),REASON_EFFECT)
	elseif choice==PAPER then
		Duel.Draw(winner,CARDS,REASON_EFFECT)
	else
		local hand=Duel.GetFieldGroup(winner,0,LOCATION_HAND)
		if #hand==0 then return end
		Duel.SendtoGrave(hand:RandomSelect(winner,math.min(CARDS,#hand)),REASON_EFFECT|REASON_DISCARD)
	end
end
