-- Gilded Crown Everybody Wants follows the victor and gains another 300 ATK each time.
local s,id=GetID()
local BASE,PER_WIN=500,300
function s.initial_effect(c)
	aux.AddEquipProcedure(c,0,nil,function() return true end)
	local e1=Effect.CreateEffect(c)
	e1:SetType(EFFECT_TYPE_EQUIP)
	e1:SetCode(EFFECT_UPDATE_ATTACK)
	e1:SetValue(function(e) return BASE+PER_WIN*e:GetHandler():GetFlagEffect(id) end)
	c:RegisterEffect(e1)
	-- Pass the Crown before the defeated monster leaves and its equips are lost.
	local e2=Effect.CreateEffect(c)
	e2:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
	e2:SetCode(EVENT_BATTLED)
	e2:SetRange(LOCATION_SZONE)
	e2:SetOperation(s.pass)
	c:RegisterEffect(e2)
end
function s.pass(e)
	local c=e:GetHandler()
	local tc=c:GetEquipTarget()
	local winner=tc and tc:GetBattleTarget()
	if not winner or not tc:IsStatus(STATUS_BATTLE_DESTROYED) or not winner:IsFaceup() or winner:IsStatus(STATUS_BATTLE_DESTROYED) then return end
	local p=winner:GetControler()
	if p~=c:GetControler() then
		if Duel.GetLocationCount(p,LOCATION_SZONE)==0 or not Duel.MoveToField(c,p,p,LOCATION_SZONE,POS_FACEUP,true) then return end
	end
	if Duel.Equip(p,c,winner) then
		c:RegisterFlagEffect(id,RESET_EVENT|RESETS_STANDARD,0,1)
	end
end
