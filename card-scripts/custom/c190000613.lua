-- Pass the Parcel skips the activation turn. On heads the turn player takes the blast.
local s,id=GetID()
local DAMAGE=2000
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetOperation(function(e) e:GetHandler():RegisterFlagEffect(id,RESET_EVENT|RESETS_STANDARD,0,1,Duel.GetTurnCount()) end)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_COIN+CATEGORY_DESTROY+CATEGORY_DAMAGE)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCode(EVENT_PHASE+PHASE_END)
	e2:SetCountLimit(1)
	e2:SetCondition(function(e) return Duel.GetTurnCount()>(e:GetHandler():GetFlagEffectLabel(id) or Duel.GetTurnCount()) end)
	e2:SetOperation(s.explode)
	c:RegisterEffect(e2)
end
function s.explode(e)
	local p=Duel.GetTurnPlayer()
	if Duel.TossCoin(p,1)==COIN_HEADS and Duel.Destroy(e:GetHandler(),REASON_EFFECT)>0 then
		Duel.Damage(p,DAMAGE,REASON_EFFECT)
	end
end
