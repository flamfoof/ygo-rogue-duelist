-- Hourfae Without a Name: when Summoned or flipped face-up its controller secretly names it with a number from 1 to 6,
-- and a coin decides whether battle or card effects cannot destroy it. In each of the opponent's Standby Phases they
-- guess the name; if they are right it goes to the GY and they draw 1 card.
local s,id=GetID()
local HIGHEST_NAME=6
-- Tells the client that the player's next answer stays secret for good.
local HINT_SECRET_ANSWER=4400000000000
-- The card carries its name, and the numbers already guessed (one bit each), as the labels of two flags.
local FLAG_NAME=id
local FLAG_GUESSED=id+1
-- The game's own texts "Cannot be destroyed by battle" and "Cannot be destroyed by card effects".
local TEXT_BATTLE_PROOF=3000
local TEXT_EFFECT_PROOF=3001
function s.initial_effect(c)
	-- EVENT_FLIP also covers a Flip Summon.
	for _,code in ipairs{EVENT_SUMMON_SUCCESS,EVENT_SPSUMMON_SUCCESS,EVENT_FLIP} do
		local e1=Effect.CreateEffect(c)
		e1:SetDescription(aux.Stringid(id,0))
		e1:SetCategory(CATEGORY_COIN)
		e1:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_F)
		e1:SetProperty(EFFECT_FLAG_DAMAGE_STEP)
		e1:SetCode(code)
		e1:SetTarget(s.nametg)
		e1:SetOperation(s.nameop)
		c:RegisterEffect(e1)
	end
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_TOGRAVE+CATEGORY_DRAW)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetCode(EVENT_PHASE+PHASE_STANDBY)
	e2:SetRange(LOCATION_MZONE)
	e2:SetCountLimit(1)
	e2:SetCondition(s.guesscon)
	e2:SetTarget(s.guesstg)
	e2:SetOperation(s.guessop)
	c:RegisterEffect(e2)
end
s.toss_coin=true
function s.nametg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetOperationInfo(0,CATEGORY_COIN,nil,0,tp,1)
end
function s.nameop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) or c:IsFacedown() then return end
	Duel.Hint(HINT_MESSAGE,tp,HINT_SECRET_ANSWER)
	Duel.Hint(HINT_SELECTMSG,tp,aux.Stringid(id,2))
	local name=Duel.AnnounceNumber(tp,table.unpack(s.unguessed(0)))
	c:ResetFlagEffect(FLAG_NAME)
	c:ResetFlagEffect(FLAG_GUESSED)
	c:RegisterFlagEffect(FLAG_NAME,RESET_EVENT|RESETS_STANDARD,0,1,name)
	c:RegisterFlagEffect(FLAG_GUESSED,RESET_EVENT|RESETS_STANDARD,0,1,0)
	if Duel.TossCoin(tp,1)==COIN_HEADS then
		s.protect(c,EFFECT_INDESTRUCTABLE_BATTLE,TEXT_BATTLE_PROOF)
	else
		s.protect(c,EFFECT_INDESTRUCTABLE_EFFECT,TEXT_EFFECT_PROOF)
	end
end
function s.protect(c,code,text)
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(text)
	e1:SetProperty(EFFECT_FLAG_CLIENT_HINT)
	e1:SetType(EFFECT_TYPE_SINGLE)
	e1:SetCode(code)
	e1:SetValue(1)
	e1:SetReset(RESET_EVENT|RESETS_STANDARD_DISABLE)
	c:RegisterEffect(e1)
end
-- The numbers whose bit is not set in `guessed`.
function s.unguessed(guessed)
	local numbers={}
	for number=1,HIGHEST_NAME do
		if guessed&(1<<number)==0 then table.insert(numbers,number) end
	end
	return numbers
end
function s.guesscon(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	return Duel.IsTurnPlayer(1-tp) and c:HasFlagEffect(FLAG_NAME) and #s.unguessed(c:GetFlagEffectLabel(FLAG_GUESSED))>0
end
function s.guesstg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return true end
	Duel.SetPossibleOperationInfo(0,CATEGORY_TOGRAVE,e:GetHandler(),1,0,0)
	Duel.SetPossibleOperationInfo(0,CATEGORY_DRAW,nil,0,1-tp,1)
end
function s.guessop(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	if not c:IsRelateToEffect(e) or not c:HasFlagEffect(FLAG_NAME) then return end
	local guesser=1-tp
	local guessed=c:GetFlagEffectLabel(FLAG_GUESSED)
	Duel.Hint(HINT_SELECTMSG,guesser,aux.Stringid(id,3))
	local guess=Duel.AnnounceNumber(guesser,table.unpack(s.unguessed(guessed)))
	c:SetFlagEffectLabel(FLAG_GUESSED,guessed|(1<<guess))
	if guess~=c:GetFlagEffectLabel(FLAG_NAME) then return end
	if Duel.SendtoGrave(c,REASON_EFFECT)>0 then Duel.Draw(guesser,1,REASON_EFFECT) end
end
