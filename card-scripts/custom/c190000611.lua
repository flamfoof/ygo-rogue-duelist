-- Midnight Festival: Lucky Dip: both players must have a card in their hand. Shuffles both hands together and deals
-- them out evenly at random. A card left over goes to the opponent, and the user draws 1 card.
local s,id=GetID()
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
	if chk==0 then return Duel.GetFieldGroupCount(tp,0,LOCATION_HAND)>0
		and Duel.IsExistingMatchingCard(nil,tp,LOCATION_HAND,0,1,e:GetHandler()) end
end
-- `count` random cards of `g`, without the card choice window of Group.RandomSelect.
function s.deal(g,count)
	local rest={}
	for c in g:Iter() do table.insert(rest,c) end
	local dealt=Group.CreateGroup()
	for _=1,count do dealt:AddCard(table.remove(rest,Duel.GetRandomNumber(1,#rest))) end
	return dealt
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local all=Duel.GetFieldGroup(tp,LOCATION_HAND,LOCATION_HAND)
	if #all==0 then return end
	local mine=s.deal(all,#all//2)
	-- Only the cards that change hands move.
	local received=mine:Filter(Card.IsControler,nil,1-tp)
	local given=(all-mine):Filter(Card.IsControler,nil,tp)
	if #received>0 then Duel.SendtoHand(received,tp,REASON_EFFECT) end
	if #given>0 then Duel.SendtoHand(given,1-tp,REASON_EFFECT) end
	Duel.ShuffleHand(tp)
	Duel.ShuffleHand(1-tp)
	if #all%2==1 then
		Duel.BreakEffect()
		Duel.Draw(tp,1,REASON_EFFECT)
	end
end
