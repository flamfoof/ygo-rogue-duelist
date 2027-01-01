-- Midnight Festival: Scavenger Hunt: the first player to Tribute Summon, to activate a Trap Card and to destroy a
-- monster by battle draws 1 card for each. When all 3 are done, this card is destroyed.
local s,id=GetID()
local RACE_TRIBUTE,RACE_TRAP,RACE_BATTLE=0,1,2
local RACES=3
-- One flag per finished race, kept on this card while it stays face-up.
local FLAG_BASE=id*10
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	c:RegisterEffect(e1)
	s.addrace(c,RACE_TRIBUTE,EVENT_SUMMON_SUCCESS,s.tributewinner)
	-- A Trap whose activation was negated never gets this far.
	s.addrace(c,RACE_TRAP,EVENT_CHAIN_SOLVED,s.trapwinner)
	s.addrace(c,RACE_BATTLE,EVENT_BATTLE_DESTROYED,s.battlewinner)
end
-- `winner` gets the event and returns the player who just did it, or nil.
function s.addrace(c,race,event,winner)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e1:SetCode(event)
	e1:SetRange(LOCATION_SZONE)
	e1:SetCondition(function(e,tp,eg,ep,ev,re,r,rp)
		return not s.isdone(e:GetHandler(),race) and winner(eg,ep,re,rp)~=nil
	end)
	e1:SetOperation(function(e,tp,eg,ep,ev,re,r,rp)
		s.finish(e:GetHandler(),race,winner(eg,ep,re,rp))
	end)
	c:RegisterEffect(e1)
end
function s.tributewinner(eg,ep)
	return eg:IsExists(Card.IsSummonType,1,nil,SUMMON_TYPE_TRIBUTE) and ep or nil
end
function s.trapwinner(eg,ep,re,rp)
	return re:IsHasType(EFFECT_TYPE_ACTIVATE) and re:IsTrapEffect() and rp or nil
end
-- If both monsters destroy each other, the turn player was first.
function s.battlewinner(eg)
	local p=Duel.GetTurnPlayer()
	if eg:IsExists(Card.IsReasonPlayer,1,nil,p) then return p end
	return eg:IsExists(Card.IsReasonPlayer,1,nil,1-p) and 1-p or nil
end
function s.isdone(c,race)
	return c:GetFlagEffect(FLAG_BASE+race)>0
end
function s.finish(c,race,winner)
	c:RegisterFlagEffect(FLAG_BASE+race,RESET_EVENT|RESETS_STANDARD,EFFECT_FLAG_CLIENT_HINT,1,0,aux.Stringid(id,race))
	Duel.Hint(HINT_CARD,0,id)
	Duel.Draw(winner,1,REASON_EFFECT)
	for other=0,RACES-1 do
		if not s.isdone(c,other) then return end
	end
	Duel.Destroy(c,REASON_EFFECT)
end
