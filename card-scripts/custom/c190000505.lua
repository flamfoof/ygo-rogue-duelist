-- Court of the Three Dials: each time the turn order is reversed, the player whose next turn was moved back draws 1
-- card, when they are next on the board if they are sitting out. (Draft Onslaught only)
local s,id=GetID()
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e2:SetCode(EVENT_ORDER_REVERSED)
	e2:SetRange(LOCATION_FZONE)
	e2:SetOperation(s.draw)
	c:RegisterEffect(e2)
end
-- ev: the seat of the player who was due next.
function s.draw(e,tp,eg,ep,ev,re,r,rp)
	Duel.Hint(HINT_CARD,0,id)
	aux.OnslaughtSeatDraws(ev)
end
