-- Midnight Festival: Balloon Darts: toss 3 coins and destroy 1 Spell or Trap your opponent controls for each heads.
-- With 3 heads, also draw 1 card.
local s,id=GetID()
local TOSSES=3
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_COIN+CATEGORY_DESTROY+CATEGORY_DRAW)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.toss_coin=true
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_COIN,nil,0,tp,TOSSES)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local heads=Duel.CountHeads(Duel.TossCoin(tp,TOSSES))
	local g=Duel.GetMatchingGroup(Card.IsSpellTrap,tp,0,LOCATION_ONFIELD,nil)
	local hits=math.min(heads,#g)
	if hits>0 then
		Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DESTROY)
		Duel.Destroy(g:Select(tp,hits,hits,nil),REASON_EFFECT)
	end
	if heads==TOSSES then Duel.Draw(tp,1,REASON_EFFECT) end
end
