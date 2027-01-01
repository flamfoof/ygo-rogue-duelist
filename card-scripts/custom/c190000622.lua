-- Musical Chairs: activate only while 3 or more monsters are on the field. At the end of each turn every monster rolls
-- a die and the lowest roll is destroyed, ties included. The controller of the last monster left draws 1 card.
local s,id=GetID()
local MONSTERS_TO_START=3
-- HINT_MESSAGE number that tells the client what a monster rolled: ROLL_HINT + card code * 10 + roll.
local ROLL_HINT=5000000000000
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetCondition(function(e,tp) return s.monstercount(tp)>=MONSTERS_TO_START end)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_DICE+CATEGORY_DESTROY+CATEGORY_DRAW)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCountLimit(1)
	e2:SetTarget(s.target)
	e2:SetOperation(s.operation)
	c:RegisterEffect(e2)
end
s.roll_dice=true
function s.monstercount(tp)
	return Duel.GetFieldGroupCount(tp,LOCATION_MZONE,LOCATION_MZONE)
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	local count=s.monstercount(tp)
	if count>1 then Duel.SetOperationInfo(0,CATEGORY_DICE,nil,0,tp,count) end
end
-- One die per monster, the monsters of tp first.
function s.roll(tp,own,their)
	if own==0 then return {Duel.TossDice(1-tp,their)} end
	return {Duel.TossDice(tp,own,their)}
end
-- Rolls for every monster and returns those with the lowest roll.
function s.losers(tp)
	local losers=Group.CreateGroup()
	local lowest=math.huge
	local own=Duel.GetFieldGroup(tp,LOCATION_MZONE,0)
	local their=Duel.GetFieldGroup(tp,0,LOCATION_MZONE)
	local rolls=s.roll(tp,#own,#their)
	local die=0
	for _,g in ipairs{own,their} do
		for tc in aux.Next(g) do
			die=die+1
			local roll=rolls[die]
			local code=tc:IsFaceup() and tc:GetCode() or 0
			Duel.Hint(HINT_MESSAGE,tc:GetControler(),ROLL_HINT+code*10+roll)
			if roll<lowest then
				lowest=roll
				losers:Clear()
			end
			if roll==lowest then losers:AddCard(tc) end
		end
	end
	return losers
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) then return end
	if s.monstercount(tp)>1 then Duel.Destroy(s.losers(tp),REASON_EFFECT) end
	local left=Duel.GetFieldGroup(tp,LOCATION_MZONE,LOCATION_MZONE)
	if #left>1 then return end
	if #left==1 then Duel.Draw(left:GetFirst():GetControler(),1,REASON_EFFECT) end
	Duel.Destroy(c,REASON_EFFECT)
end
