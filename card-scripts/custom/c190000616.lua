-- Pinky Promise pays the opponent on an attack declaration, otherwise its controller next turn.
local s,id=GetID()
local DRAW=2
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetOperation(function(e) e:GetHandler():RegisterFlagEffect(id,RESETS_STANDARD_PHASE_END,0,1) end)
	c:RegisterEffect(e1)
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,0))
	e2:SetCategory(CATEGORY_DRAW+CATEGORY_DESTROY)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_TRIGGER_F)
	e2:SetRange(LOCATION_SZONE)
	e2:SetCode(EVENT_ATTACK_ANNOUNCE)
	e2:SetCondition(function(e,tp) return Duel.GetAttacker():IsControler(tp) end)
	e2:SetOperation(s.broken)
	c:RegisterEffect(e2)
	local e3=e2:Clone()
	e3:SetDescription(aux.Stringid(id,1))
	e3:SetCategory(CATEGORY_DRAW+CATEGORY_TOGRAVE)
	e3:SetCode(EVENT_PHASE+PHASE_END)
	e3:SetCountLimit(1)
	e3:SetCondition(function(e,tp) return Duel.IsTurnPlayer(tp) and not e:GetHandler():HasFlagEffect(id) end)
	e3:SetOperation(s.kept)
	c:RegisterEffect(e3)
end
function s.broken(e,tp)
	if Duel.Destroy(e:GetHandler(),REASON_EFFECT)>0 then Duel.Draw(1-tp,DRAW,REASON_EFFECT) end
end
function s.kept(e,tp)
	if Duel.SendtoGrave(e:GetHandler(),REASON_EFFECT)>0 then Duel.Draw(tp,DRAW,REASON_EFFECT) end
end
