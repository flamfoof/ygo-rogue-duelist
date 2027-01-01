-- Midnight Festival: The Auction: reveals the top card of both Decks. Each player secretly bids LP, both pay, and the
-- higher bidder adds both cards to their hand; a tie counts as a win for the user. If the opponent wins, the user
-- draws 1 card.
local s,id=GetID()
-- Duel.Hint(HINT_MESSAGE) numbers the client reads: hide a player's next answer, then show both.
local HINT_HIDE_ANSWER=4400000000001
local HINT_REVEAL_ANSWERS=4400000000002
local MAX_BID=3000
local BID_STEP=500
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_TOHAND+CATEGORY_DRAW)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.GetFieldGroupCount(tp,LOCATION_DECK,0)>0
		and Duel.GetFieldGroupCount(tp,0,LOCATION_DECK)>0 end
end
function s.bid(p)
	local bids={0}
	for bid=BID_STEP,MAX_BID,BID_STEP do
		if bid<Duel.GetLP(p) and Duel.CheckLPCost(p,bid) then table.insert(bids,bid) end
	end
	Duel.Hint(HINT_MESSAGE,p,HINT_HIDE_ANSWER)
	Duel.Hint(HINT_SELECTMSG,p,aux.Stringid(id,0))
	-- AnnounceNumber also returns the position of the answer.
	local bid=Duel.AnnounceNumber(p,table.unpack(bids))
	return bid
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local lots=Duel.GetDecktopGroup(tp,1)+Duel.GetDecktopGroup(1-tp,1)
	if #lots<2 then return end
	Duel.ConfirmDecktop(tp,1)
	Duel.ConfirmDecktop(1-tp,1)
	local mine=s.bid(tp)
	local theirs=s.bid(1-tp)
	Duel.Hint(HINT_MESSAGE,tp,HINT_REVEAL_ANSWERS)
	if mine>0 then Duel.PayLPCost(tp,mine) end
	if theirs>0 then Duel.PayLPCost(1-tp,theirs) end
	local winner=theirs>mine and 1-tp or tp
	-- Taking the top cards leaves the order of the Decks as it is.
	Duel.DisableShuffleCheck()
	Duel.SendtoHand(lots,winner,REASON_EFFECT)
	Duel.ShuffleHand(winner)
	if winner~=tp then
		Duel.BreakEffect()
		Duel.Draw(tp,1,REASON_EFFECT)
	end
end
