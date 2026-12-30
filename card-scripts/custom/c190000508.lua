-- Forgotten Hourfae: during your turn only, gains 400 ATK for each turn between your last turn and this one (max.
-- 2000). In your first turn there is no last one, so it gains nothing. (Draft Onslaught only)
local s,id=GetID()
local ATK_PER_TURN,MOST_ATK=400,2000
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(s.value)
	c:RegisterEffect(e1)
end
function s.value(e,c)
	local tp=e:GetHandlerPlayer()
	if not Duel.IsTurnPlayer(tp) then return 0 end
	local last=aux.OnslaughtPreviousTurn(aux.OnslaughtSeat(tp))
	if last==0 then return 0 end
	return math.min((Duel.GetTurnCount()-last-1)*ATK_PER_TURN,MOST_ATK)
end
