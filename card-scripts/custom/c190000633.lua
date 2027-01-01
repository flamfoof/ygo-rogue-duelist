-- Midnight Festival: Encore!: banish 1 "Midnight Festival" Normal Spell from your GY that you could activate now. This
-- card's effect becomes the effect of that Spell.
local s,id=GetID()
local SET_MIDNIGHT_FESTIVAL=0xf50
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMING_MAIN_END|TIMING_END_PHASE)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.listed_series={SET_MIDNIGHT_FESTIVAL}
function s.filter(c)
	return c:IsSetCard(SET_MIDNIGHT_FESTIVAL) and c:IsNormalSpell() and c:IsAbleToRemoveAsCost()
		and c:CheckActivateEffect(false,true,false)~=nil
end
-- The label object is the Spell's effect. What the Spell's own target function leaves there is kept on that effect
-- until this card resolves.
function s.target(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then
		local target=e:GetLabelObject():GetTarget()
		return target and target(e,tp,eg,ep,ev,re,r,rp,0,chkc)
	end
	if chk==0 then return Duel.IsExistingMatchingCard(s.filter,tp,LOCATION_GRAVE,0,1,nil) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_REMOVE)
	local g=Duel.SelectMatchingCard(tp,s.filter,tp,LOCATION_GRAVE,0,1,1,nil)
	local spell=g:GetFirst():CheckActivateEffect(false,true,false)
	Duel.Remove(g,POS_FACEUP,REASON_COST)
	e:SetCategory(spell:GetCategory())
	e:SetProperty(spell:GetProperty())
	e:SetLabel(spell:GetLabel())
	e:SetLabelObject(spell:GetLabelObject())
	local target=spell:GetTarget()
	if target then target(e,tp,eg,ep,ev,re,r,rp,1) end
	spell:SetLabelObject(e:GetLabelObject())
	e:SetLabelObject(spell)
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local spell=e:GetLabelObject()
	if not spell then return end
	e:SetLabelObject(spell:GetLabelObject())
	local operation=spell:GetOperation()
	if operation then operation(e,tp,eg,ep,ev,re,r,rp) end
end
