-- Midnight Festival: Haunted House: when an opponent's monster attacks, roll a die for each Attack Position monster
-- they control. Low rolls send the monster back to its owner's hand; the higher its Level, the lower it must roll.
local s,id=GetID()
-- The client shows a roll from this number plus the monster's code times 10 plus the roll.
local HINT_MONSTER_ROLL=5000000000000
function s.initial_effect(c)
	local e1=Effect.CreateEffect(c)
	e1:SetCategory(CATEGORY_DICE+CATEGORY_TOHAND)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_ATTACK_ANNOUNCE)
	e1:SetCondition(function(e,tp) return Duel.GetAttacker():IsControler(1-tp) end)
	e1:SetTarget(s.target)
	e1:SetOperation(s.activate)
	c:RegisterEffect(e1)
end
s.roll_dice=true
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	local g=Duel.GetMatchingGroup(Card.IsAttackPos,tp,0,LOCATION_MZONE,nil)
	if chk==0 then return #g>0 end
	Duel.SetOperationInfo(0,CATEGORY_DICE,nil,0,tp,#g)
	Duel.SetPossibleOperationInfo(0,CATEGORY_TOHAND,g,1,0,0)
end
-- The highest roll that scares the monster; one without a Level is never scared.
function s.highestscare(c)
	if not c:HasLevel() then return 0 end
	if c:IsLevelBelow(4) then return 3 end
	return c:IsLevelBelow(6) and 2 or 1
end
function s.activate(e,tp,eg,ep,ev,re,r,rp)
	local scared=Group.CreateGroup()
	for tc in Duel.GetMatchingGroup(Card.IsAttackPos,tp,0,LOCATION_MZONE,nil):Iter() do
		local roll=Duel.TossDice(tp,1)
		local code=tc:IsFaceup() and tc:GetCode() or 0
		Duel.Hint(HINT_MESSAGE,1-tp,HINT_MONSTER_ROLL+code*10+roll)
		if roll<=s.highestscare(tc) then scared:AddCard(tc) end
	end
	if #scared>0 then Duel.SendtoHand(scared,nil,REASON_EFFECT) end
end
