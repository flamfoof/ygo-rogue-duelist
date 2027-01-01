-- Grandfather of the Tall Clock counts completed turns.
local s,id=GetID()
local PER_TURN,MAX_GAIN=100,1300
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetProperty(EFFECT_FLAG_SINGLE_RANGE)
	e1:SetRange(LOCATION_MZONE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(function() return math.min((Duel.GetTurnCount()-1)*PER_TURN,MAX_GAIN) end)
	c:RegisterEffect(e1)
end
