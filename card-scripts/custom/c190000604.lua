-- Hourfae Who Always Cheats: gains 200 ATK each time a coin is tossed or a die is rolled. Once per turn its controller
-- can have either player's toss or roll done again; the second result counts.
local s,id=GetID()
local ATK_GAIN=200
function s.initial_effect(c)
	-- A toss done again is a second toss, and the engine reports both.
	for _,code in ipairs{EVENT_TOSS_COIN,EVENT_TOSS_DICE} do
		local e1=Effect.CreateEffect(c)
		e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e1:SetCode(code)
		e1:SetRange(LOCATION_MZONE)
		e1:SetOperation(s.grow)
		c:RegisterEffect(e1)
	end
	local redo={[EVENT_TOSS_COIN_NEGATE]=s.tossagain,[EVENT_TOSS_DICE_NEGATE]=s.rollagain}
	for _,code in ipairs{EVENT_TOSS_COIN_NEGATE,EVENT_TOSS_DICE_NEGATE} do
		local e2=Effect.CreateEffect(c)
		e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
		e2:SetCode(code)
		e2:SetRange(LOCATION_MZONE)
		e2:SetCondition(function(e) return not e:GetHandler():HasFlagEffect(id) end)
		e2:SetOperation(redo[code])
		c:RegisterEffect(e2)
	end
end
function s.grow(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	local count=ev&0xff
	if e:GetCode()==EVENT_TOSS_DICE then count=count+(ev>>16) end
	e1:SetValue(ATK_GAIN*count)
	e1:SetReset(RESET_EVENT|RESETS_STANDARD_DISABLE)
	c:RegisterEffect(e1)
end
-- Asks the controller, and notes on the card that it cheated this turn: coins and dice share the one chance.
function s.cheats(e,tp)
	local c=e:GetHandler()
	if c:HasFlagEffect(id) or not Duel.SelectEffectYesNo(tp,c,aux.Stringid(id,0)) then return false end
	Duel.Hint(HINT_CARD,0,id)
	c:RegisterFlagEffect(id,RESETS_STANDARD_PHASE_END,0,1)
	return true
end
function s.tossagain(e,tp,eg,ep,ev,re,r,rp)
	if s.cheats(e,tp) then Duel.TossCoin(ep,ev) end
end
-- ev holds the number of dice each player rolls: ep's in the low half, the other player's in the high half.
function s.rollagain(e,tp,eg,ep,ev,re,r,rp)
	if s.cheats(e,tp) then Duel.TossDice(ep,ev&0xff,ev>>16) end
end
