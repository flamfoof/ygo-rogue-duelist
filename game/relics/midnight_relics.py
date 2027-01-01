"""The nine Midnight Games relics and their duel rules."""

ROWS = (
    (
        "boomerang",
        "Boomerang",
        80,
        "Once per Duel: The first Normal Spell Card you activate returns to your hand at the end of that turn.",
        "Spell Reproduction",
        "spell",
    ),
    (
        "tin_can_telephone",
        "Tin-Can Telephone",
        70,
        "Once per turn, at the start of your Standby Phase: Look at 1 random card in your opponent's hand.",
        "Confiscation",
        "other",
    ),
    (
        "hide_under_the_covers",
        "Hide Under The Covers",
        90,
        "Once per Duel, when your LP become 2000 or less: No monster can attack you until the end of your opponent's next turn.",
        "Threatening Roar",
        "defense",
    ),
    (
        "training_wheels",
        "Training Wheels",
        90,
        "Until the end of your third turn each Duel, monsters you Normal or Special Summoned face-up cannot be destroyed by battle.",
        "Waboku",
        "defense",
    ),
    (
        "monster_under_the_bed",
        "Monster Under the Bed",
        90,
        "Once per Duel, when a monster attacks you directly: Special Summon 1 random Level 4 or lower monster from your Deck in Defense Position.",
        "A Hero Emerges",
        "summon",
    ),
    (
        "participation_ribbon",
        "Participation Ribbon",
        80,
        "Once per turn, when a monster you control is destroyed by battle: Toss a coin. Heads: Draw 1 card. Tails: Your opponent gains 500 LP.",
        "Time Wizard",
        "coin",
    ),
    (
        "hand_me_downs",
        "Hand-Me-Downs",
        80,
        "When you Tribute Summon a monster: It gains 300 ATK/DEF for each monster you Tributed for it.",
        "Soul Exchange",
        "tribute",
    ),
    (
        "dessert_first",
        "Dessert First",
        90,
        "During your first Standby Phase: Draw 3 cards. Skip your next 3 Draw Phases.",
        "Pot of Greed",
        "draw",
    ),
    (
        "table_flip",
        "Table Flip",
        95,
        "Once per Duel, when 3 or more of your cards have been destroyed in a single turn: You can pay 80% of your LP to destroy all cards on the field.",
        "Dark Hole",
        "destruction",
    ),
)
PREFIX = "midnight_"

# The seat adapters translate literal player arguments and turn checks in these scripts.
# Use the event's own turn number for state that spans controller changes.
LUA = {
    "boomerang": """
local first,turn=nil,nil
watch(EVENT_CHAINING,function(e,tp,eg,ep,ev,re,r,rp)
 if turn or rp~=0 or not re:IsHasType(EFFECT_TYPE_ACTIVATE) then return end
 local c=re:GetHandler()
 if c:GetType()&(TYPE_SPELL|TYPE_CONTINUOUS|TYPE_FIELD|TYPE_EQUIP|TYPE_RITUAL|TYPE_QUICKPLAY)==TYPE_SPELL then
  first,turn=c,Duel.GetTurnCount()
 end
end)
watch(EVENT_PHASE+PHASE_END,function()
 local c=first
 first=nil
 if c and turn==Duel.GetTurnCount() and c:IsLocation(LOCATION_GRAVE) and c:IsAbleToHand() then
  Duel.SendtoHand(c,0,REASON_EFFECT)
 end
end)
""",
    "tin_can_telephone": """
local peeked
watch(EVENT_PHASE_START+PHASE_STANDBY,function()
 if Duel.GetTurnPlayer()~=0 or peeked==Duel.GetTurnCount() then return end
 peeked=Duel.GetTurnCount()
 local hand=Duel.GetFieldGroup(0,0,LOCATION_HAND)
 if #hand==0 then return end
 --[[relic-hint]]
 Duel.ConfirmCards(0,hand:RandomSelect(0,1))
 Duel.ShuffleHand(1)
end)
""",
    "hide_under_the_covers": """
local LIMIT=2000
local used,protected=false,false
local opponent_end
watch(EVENT_ADJUST,function()
 local lp=Duel.GetLP(0)
 if used or lp==0 or lp>LIMIT then return end
 used,protected=true,true
 opponent_end=nil
 -- If it starts on the opponent's turn, their following turn is the next one.
 if Duel.GetTurnPlayer()==1 then opponent_end=Duel.GetTurnCount() end
 --[[relic-hint]]
end)
watch(EVENT_PHASE+PHASE_END,function()
 if protected and Duel.GetTurnPlayer()==1 and opponent_end~=Duel.GetTurnCount() then protected=false end
end)
local shield=Effect.GlobalEffect()
shield:SetType(EFFECT_TYPE_FIELD)
shield:SetCode(EFFECT_CANNOT_ATTACK)
shield:SetTargetRange(0,LOCATION_MZONE)
shield:SetCondition(function() return protected end)
Duel.RegisterEffect(shield,0)
""",
    "training_wheels": """
local SAFE_TURNS=3
local turns,last=0,nil
watch(EVENT_PHASE+PHASE_END,function()
 local turn=Duel.GetTurnCount()
 if Duel.GetTurnPlayer()==0 and last~=turn then turns,last=turns+1,turn end
end)
local function protect(e,tp,eg)
 if turns>=SAFE_TURNS then return end
 for c in aux.Next(eg) do
  if c:IsFaceup() and c:IsSummonPlayer(0) then
   local safe=Effect.CreateEffect(c)
   safe:SetType(EFFECT_TYPE_SINGLE)
   safe:SetCode(EFFECT_INDESTRUCTABLE_BATTLE)
   safe:SetValue(function() return turns<SAFE_TURNS end)
   safe:SetReset(RESET_EVENT|RESETS_STANDARD)
   c:RegisterEffect(safe)
  end
 end
end
watch(EVENT_SUMMON_SUCCESS,protect)
watch(EVENT_SPSUMMON_SUCCESS,protect)
""",
    "monster_under_the_bed": """
local MAX_LEVEL=4
local used=false
watch(EVENT_ATTACK_ANNOUNCE,function(e)
 if used or Duel.GetTurnPlayer()~=1 or Duel.GetAttackTarget() or Duel.GetLocationCount(0,LOCATION_MZONE)<1 then return end
 local candidates=Duel.GetMatchingGroup(function(c)
  return c:IsLevelBelow(MAX_LEVEL) and c:IsCanBeSpecialSummoned(e,0,0,false,false,POS_FACEUP_DEFENSE)
 end,0,LOCATION_DECK,0,nil)
 if #candidates==0 then return end
 used=true
 --[[relic-hint]]
 Duel.SpecialSummon(candidates:RandomSelect(0,1),0,0,0,false,false,POS_FACEUP_DEFENSE)
end)
""",
    "participation_ribbon": """
local GIFT=500
local last
watch(EVENT_BATTLE_DESTROYED,function(e,tp,eg)
 local turn=Duel.GetTurnCount()
 if last==turn or not eg:IsExists(function(c) return c:IsPreviousControler(0) end,1,nil) then return end
 last=turn
 --[[relic-hint]]
 if Duel.TossCoin(0,1)==COIN_HEADS then
  Duel.Draw(0,1,REASON_EFFECT)
 else
  Duel.Recover(1,GIFT,REASON_EFFECT)
 end
end)
""",
    "hand_me_downs": """
local PER_TRIBUTE=300
watch(EVENT_SUMMON_SUCCESS,function(e,tp,eg)
 for c in aux.Next(eg) do
  if c:IsSummonPlayer(0) and c:IsTributeSummoned() then
   local gain=#c:GetMaterial()*PER_TRIBUTE
   if gain>0 then
    --[[relic-hint]]
    for _,code in ipairs{EFFECT_UPDATE_ATTACK,EFFECT_UPDATE_DEFENSE} do
     local bonus=Effect.CreateEffect(c)
     bonus:SetType(EFFECT_TYPE_SINGLE)
     bonus:SetCode(code)
     bonus:SetValue(gain)
     bonus:SetReset(RESET_EVENT|RESETS_STANDARD)
     c:RegisterEffect(bonus)
    end
   end
  end
 end
end)
""",
    "dessert_first": """
local DRAW_COUNT=3
local used=false
watch(EVENT_PHASE_START+PHASE_STANDBY,function()
 if used or Duel.GetTurnPlayer()~=0 then return end
 used=true
 Duel.Draw(0,DRAW_COUNT,REASON_EFFECT)
 Duel.SkipPhase(0,PHASE_DRAW,RESET_PHASE|PHASE_DRAW|RESET_SELF_TURN,DRAW_COUNT)
end)
""",
    "table_flip": """
local THRESHOLD,COST_PERCENT=3,80
local used,turn,count=false,0,0
watch(EVENT_DESTROYED,function(e,tp,eg)
 if used then return end
 if turn~=Duel.GetTurnCount() then turn,count=Duel.GetTurnCount(),0 end
 local before=count
 count=count+eg:FilterCount(function(c) return c:GetOwner()==0 end,nil)
 if before>=THRESHOLD or count<THRESHOLD then return end
 local cost=math.floor(Duel.GetLP(0)*COST_PERCENT/100)
 if not Duel.CheckLPCost(0,cost) then return end
 --[[relic-ask]]
 if not Duel.SelectYesNo(0,94) then return end
 used=true
 e:Reset()
 Duel.PayLPCost(0,cost)
 Duel.Destroy(Duel.GetFieldGroup(0,LOCATION_ONFIELD,LOCATION_ONFIELD),REASON_EFFECT)
end)
""",
}

WATCH = """do
local function watch(code,operation)
 local e=Effect.GlobalEffect()
 e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS)
 e:SetCode(code)
 if code==EVENT_PHASE+PHASE_END then e:SetCountLimit(1) end
 e:SetOperation(operation)
 Duel.RegisterEffect(e,0)
end
"""


def install(artifact):
    """Register the set in the campaign and Draft relic catalogs."""
    for key, name, price, text, art, tag in ROWS:
        artifact(key, name, price, text, art, PREFIX + key, 0, tag)


def effect(kind):
    """Return an independent copy of one Midnight Games relic script."""
    script = LUA.get(kind.removeprefix(PREFIX)) if kind.startswith(PREFIX) else None
    return WATCH + script + "end" if script else None
