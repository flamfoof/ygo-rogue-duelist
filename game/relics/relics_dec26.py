"""The 150K + Christmas poll's wish shadow relics the user picked on 2026-12-26 from the top-30 sheet of
D:/Codex Exports/Survey/150k-wish-relics (top30-2026-12-26), each reworked by the user:

- #1 Deck Master: a chosen monster is Special Summoned during your 5th Standby Phase; if it leaves the field, that Duel's
  coin rewards are 500 lower.
- #3 Lich's Mastery: once per Duel 0 LP becomes 1 LP and your Deck is banished but its last card; your first Standby Phase
  banishes the top half of your Deck.
- #6 Millennium Puzzlebox: 1 more copy of every card in your character's pack, and the CPU plays your Duels from now on.
- #9 Straight Field: ATK/DEF up by Level x 100, a 5-Level straight wins, 1 monster of each Level at most.
- #11 Sacrifices Must Be Made: at the end of each End Phase the turn player sends 1 card they control to the GY, or loses.
- #15 Disposable Cards: every shop card and pack costs 1 coin; each card you activate or Summon may leave your collection.
- #18 Bonz Voyage: each Standby Phase a "Call of the Haunted" comes with a "Skull Servant" as its monster; a "Call of the
  Haunted" that leaves the field deals its monster's original ATK as damage to the player.
- #24 Reversed Duel: battle damage, except from direct attacks, goes to the other player.
- #27 Naughty or Nice: a coin at the start of each Duel: 2 more cards in hand, or 10 Stinkers in the Deck.

Hooks: passives.script adds after_curses (Lich's Mastery's banish comes after the Miller curse); approved_relics calls
eligible and costs_one_coin; settle gives Millennium Puzzlebox's copies (cursed_relics.choose, relics_dec24b.devil_bought,
debug_codes.give_relic and prepare_duel call it); relics_dec9b's card choice asks for the Deck Master;
campaign_expansion calls penalty (coin rewards) and after_duel (Disposable Cards). The client: Straight Field's win plays
the Exodia finale with its 5 monsters (win-source.js), the CPU plays the player's prompts with Millennium Puzzlebox
(mobile.js schedulePartner) and keeps a card on the field under Sacrifices Must Be Made (src/ai/upkeep-guard.js).
"""

import random

from game_types import Rng, Run

# Shadow relics (approved_relics.CURSED rows: number, key, name, text, illustration).
CURSED = [
    (
        84,
        "deck_master",
        "Deck Master",
        "When you acquire this relic: Choose 1 monster in your Deck; it becomes your Deck Master. During your 5th Standby Phase of each Duel: Special Summon your Deck Master from your hand, Deck, Extra Deck or GY, ignoring its Summoning conditions. If it leaves the field after being Summoned this way, your coin rewards for that Duel are reduced by 500.",
        "A Hero Emerges",
    ),
    (
        85,
        "lichs_mastery",
        "Lich's Mastery",
        "Once per Duel, if your LP would become 0: They become 1 instead, then banish all cards in your Deck face-down, except the bottom card. During your first Standby Phase of each Duel: Banish the top half of your Deck face-down (rounded down).",
        "Fushioh Richie",
    ),
    (
        86,
        "millennium_puzzlebox",
        "Millennium Puzzlebox",
        "When you acquire this relic: Add 1 copy of every card in your character's pack to your card pool. From now until the end of this run, the CPU plays your Duels for you.",
        "Puppet Master",
    ),
    (
        87,
        "straight_field",
        "Straight Field",
        "Monsters you control gain ATK/DEF equal to their Level × 100. You cannot control more than 1 monster of each Level. If you control 5 monsters whose Levels are in sequence (for example 1-2-3-4-5) at the end of your turn, and still do during the End Phase of your opponent's next turn: You win the Duel.",
        "Jack's Knight",
    ),
    (
        88,
        "sacrifices_must_be_made",
        "Sacrifices Must Be Made",
        "At the end of each player's End Phase: That player sends 1 card they control to the GY. If they cannot, they lose the Duel.",
        "Tribute Doll",  # its own picture (user, 2026-12-26; Kamikaze Attack has Blast Held by a Tribute)
    ),
    (
        89,
        "disposable_cards",
        "Disposable Cards",
        "All cards and booster packs in the shop cost 1 coin. After each Duel: Each time you activated or Summoned a card during it, there is a 50% chance 1 copy of that card is removed from your card pool.",
        "Disappear",
    ),
    (
        90,
        "bonz_voyage",
        "Bonz Voyage",
        'During each of your Standby Phases: Place 1 "Call of the Haunted" from outside the Deck face-up in your Spell & Trap Zone, and if you do, Special Summon 1 "Skull Servant" from outside the Deck, as if by its effect. Banish that "Call of the Haunted" when it leaves the field. Each time a "Call of the Haunted" you control leaves the field: Take damage equal to the original ATK of the monster it Special Summoned.',
        "Spirit Caller",
    ),
    (
        91,
        "reversed_duel",
        "Reversed Duel",
        "Battle damage either player would take, except from direct attacks, is inflicted to the other player instead.",
        "Reverse Trap",
    ),
    (
        92,
        "naughty_or_nice",
        "Naughty or Nice",
        'At the start of each Duel: Toss a coin. Heads (Nice): Draw 2 cards. Tails (Naughty): Shuffle 10 random cards from the "Stinkers" pack into your Deck; they are only in your Deck for this Duel.',
        "Driving Snow",
    ),
]
# How the shadow relic screen splits these into their upside and drawback (approved_relics.CURSED_PARTS).
CURSED_PARTS = {
    "cursed_deck_master": (
        "Choose a monster in your Deck: it is Special Summoned during your 5th Standby Phase, ignoring its Summoning conditions.",
        "If it leaves the field, your coin rewards for that Duel are reduced by 500.",
    ),
    "cursed_lichs_mastery": (
        "Once per Duel, if your LP would become 0, they become 1 instead.",
        "In every Duel, your first Standby Phase banishes the top half of your Deck. When this relic saves you, the rest of your Deck is also banished, except its bottom card.",
    ),
    "cursed_millennium_puzzlebox": (
        "Add 1 copy of every card in your character's pack to your card pool.",
        "The CPU plays your Duels for you until the end of the run.",
    ),
    "cursed_straight_field": (
        "Your monsters gain ATK/DEF equal to their Level × 100, and a straight of 5 Levels wins the Duel.",
        "You cannot control more than 1 monster of each Level.",
    ),
    "cursed_sacrifices_must_be_made": (
        "At the end of your opponent's End Phase, they must send 1 card they control to the GY, or they lose.",
        "At the end of your End Phase, you must send 1 card you control to the GY, or you lose.",
    ),
    "cursed_disposable_cards": (
        "All cards and booster packs in the shop cost 1 coin.",
        "Each card you activate or Summon has a 50% chance to leave your card pool after the Duel.",
    ),
    "cursed_bonz_voyage": (
        'During each of your Standby Phases: Place 1 "Call of the Haunted" from outside the Deck face-up in your Spell & Trap Zone, and if you do, Special Summon 1 "Skull Servant" from outside the Deck, as if by its effect.',
        'Banish that "Call of the Haunted" when it leaves the field. Each time a "Call of the Haunted" you control leaves the field: Take damage equal to the original ATK of the monster it Special Summoned.',
    ),
    "cursed_reversed_duel": (
        "Battle damage you would take, except from direct attacks, goes to your opponent.",
        "Battle damage your opponent would take, except from direct attacks, goes to you.",
    ),
    "cursed_naughty_or_nice": (
        "At the start of each Duel, toss a coin. Heads: Draw 2 cards.",
        'Tails: 10 random "Stinkers" cards are shuffled into your Deck for that Duel.',
    ),
}
CURSED_KEYS = frozenset("cursed_" + r[1] for r in CURSED)
DECK_MASTER = "cursed_deck_master"
PUZZLEBOX = "cursed_millennium_puzzlebox"
DISPOSABLE = "cursed_disposable_cards"
# Campaign-only relics a Draft match leaves out (draft_relics.NOT_IN_DUEL): a card chosen in the campaign, card pool
# copies and the CPU playing, shop prices and the card pool.
NOT_IN_DUEL = (DECK_MASTER, PUZZLEBOX, DISPOSABLE)

DECK_MASTER_STANDBY = 5  # the Deck Master comes during its owner's 5th Standby Phase
DECK_MASTER_PENALTY = 500  # coin rewards lost when the Deck Master leaves the field
DECK_MASTER_LINE = "Deck Master"  # the payout line of that loss
# Hint the Lua sends when the Deck Master leaves the field; duel.js turns it into a relic_used event.
DECK_MASTER_LEFT_HINT = 900000301
DECK_MASTER_LEFT = "deck_master_left"
STRAIGHT_LENGTH = 5  # monsters with Levels in sequence that win with Straight Field
STRAIGHT_STEP = 100  # ATK/DEF per Level
# The win reasons Straight Field and Sacrifices Must Be Made use (no EDOPro card uses them; Gun has 0x70).
STRAIGHT_WIN_REASON = 0x71
SACRIFICE_WIN_REASON = 0x72
# Description of a relic step that waits until nothing else is left in the End Phase (the client's src/engine/last-step.js).
LAST_STEP_DESC = 1960020000
HAND_LIMIT = 6  # the rules' hand size limit, when no effect changes it
CALL_OF_THE_HAUNTED = 97077563
SKULL_SERVANT = 32274490
NICE_DRAW = 2  # cards drawn on Heads
NAUGHTY_CARDS = 10  # Stinkers cards on Tails
DISPOSE_CHANCE = 0.5  # chance per activation or Summon that a copy leaves the card pool
DISPOSED_LINE = "Disposable Cards"  # key of the victory window's list of removed cards (run['disposed_cards'])


# ---- duel scripts ------------------------------------------------------------------------------------------------------
def _once(name: str, body: str) -> str:
    """A script both duelists may own (Tag, the opponent's copy) registers once per Duel (relics_dec25._once)."""
    from relics_dec25 import _once as once

    return once(name, body)


def deck_master() -> str:
    """Deck Master: during the owner's 5th Standby Phase, the first copy found in the hand, Deck, Extra Deck or GY is
    Special Summoned ignoring its Summoning conditions (mandatory; nothing happens without a free zone). If it leaves the
    field after that, hint DECK_MASTER_LEFT_HINT tells the client once (campaign_expansion takes the coins off).
    DECK_MASTER_CODE is the chosen card (fill below; 0 before one is chosen, which matches no card).
    """
    return f"""do local count,master,told=0,nil,false
local function free(c) if c:IsLocation(LOCATION_EXTRA) then return Duel.GetLocationCountFromEx(0,0,nil,c)>0 end return Duel.GetLocationCount(0,LOCATION_MZONE)>0 end
local function want(c,e) return c:IsCode(DECK_MASTER_CODE) and c:IsMonster() and c:IsCanBeSpecialSummoned(e,0,0,true,false) and free(c) end
local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_STANDBY)
e:SetCondition(function() return Duel.GetTurnPlayer()==0 and count<{DECK_MASTER_STANDBY} end)
e:SetOperation(function(e) count=count+1 if count<{DECK_MASTER_STANDBY} then return end
 local tc=Duel.GetMatchingGroup(want,0,LOCATION_HAND|LOCATION_DECK|LOCATION_EXTRA|LOCATION_GRAVE,0,nil,e):GetFirst() if not tc then return end
 --[[relic-hint]] if Duel.SpecialSummon(tc,0,0,0,true,false,POS_FACEUP)>0 then tc:CompleteProcedure() master=tc end end)
Duel.RegisterEffect(e,0)
local l=Effect.GlobalEffect() l:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) l:SetCode(EVENT_LEAVE_FIELD)
l:SetCondition(function(e,tp,eg) return master and not told and eg:IsContains(master) end)
l:SetOperation(function() told=true master=nil Duel.Hint(HINT_MESSAGE,0,{DECK_MASTER_LEFT_HINT}) end)
Duel.RegisterEffect(l,0) end"""


def lichs_mastery() -> str:
    """Lich's Mastery's save: once per Duel the player cannot lose at 0 LP (EFFECT_CANNOT_LOSE_LP, as Phoenix Rebirth);
    LP that reach 0 become 1, then the Deck is banished face-down except its bottom card.
    """
    return """do local used=false local shield=Effect.GlobalEffect()
shield:SetType(EFFECT_TYPE_FIELD) shield:SetCode(EFFECT_CANNOT_LOSE_LP) shield:SetProperty(EFFECT_FLAG_PLAYER_TARGET) shield:SetTargetRange(1,0) shield:SetCondition(function() return not used end) Duel.RegisterEffect(shield,0)
local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_ADJUST)
e:SetOperation(function() if used or Duel.GetLP(0)>0 then return end used=true Duel.SetLP(0,1)
 local n=Duel.GetFieldGroupCount(0,LOCATION_DECK,0) --[[relic-hint]]
 if n>1 then Duel.Remove(Duel.GetDecktopGroup(0,n-1),POS_FACEDOWN,REASON_EFFECT) end end)
Duel.RegisterEffect(e,0) end"""


def lichs_banish() -> str:
    """Lich's Mastery's drawback: at the start of the player's first Standby Phase, the top half of the Deck (rounded down) is
    banished face-down. passives.script adds it after the curses, so it comes after the Miller curse's mill.
    """
    return """do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_STANDBY)
e:SetCondition(function() return Duel.GetTurnPlayer()==0 end)
e:SetOperation(function(e) e:Reset() local n=math.floor(Duel.GetFieldGroupCount(0,LOCATION_DECK,0)/2)
 --[[relic-hint]] if n>0 then Duel.Remove(Duel.GetDecktopGroup(0,n),POS_FACEDOWN,REASON_EFFECT) end end)
Duel.RegisterEffect(e,0) end"""


def straight_field() -> str:
    """Straight Field: the Level boost, the one-monster-per-Level lock on Summons and Sets, and the win. A straight seen at
    the start of the player's End Phase wins at the start of the opponent's next End Phase if it is still there; Duel.Win
    passes the 5 monsters' codes in Level order, so the client's Exodia finale shows them that way (win-source.js).
    The lock lets a Tribute, Ritual or Fusion Summon through when the monster of that Level can be used for it (user,
    2026-12-28, flag fe2a0158). The core asks before the materials are chosen, so `used_up` only says it could be; if the
    player keeps it after all, it goes to the GY once the new monster is there.
    A Special Summon whose cost Tributes that monster goes through too (Knight's Title, Metamorphosis, Lonefire Blossom;
    Discord, 2026-12-31). The core asks the lock before the cost is paid, so `pays` runs the cost's own check and notes
    which monsters it accepts (`found`); inside a cost's filter only the monster being looked at counts (`paying`).
    """
    return f"""do local armed=false
local function boost(e,c) return c:GetLevel()*{STRAIGHT_STEP} end
local a=Effect.GlobalEffect() a:SetType(EFFECT_TYPE_FIELD) a:SetCode(EFFECT_UPDATE_ATTACK) a:SetTargetRange(LOCATION_MZONE,0) a:SetValue(boost) Duel.RegisterEffect(a,0)
local d=a:Clone() d:SetCode(EFFECT_UPDATE_DEFENSE) Duel.RegisterEffect(d,0)
local function same(c) local lv=c:GetLevel() return Duel.GetMatchingGroup(function(x) return x~=c and lv>0 and x:GetLevel()==lv end,0,LOCATION_MZONE,0,nil) end
local function is(sumtype,kind) return sumtype and sumtype&kind==kind end
local function used_up(x,c,sumtype)
 if is(sumtype,SUMMON_TYPE_RITUAL) then return c:GetMaterialCount()>0 or x:IsReleasableByEffect() end
 if is(sumtype,SUMMON_TYPE_FUSION) then
  return c:GetMaterialCount()>0 or c:ListsCodeAsMaterial(x:GetCode())
   or c:CheckFusionMaterial(Duel.GetMatchingGroup(Card.IsMonster,0,LOCATION_HAND|LOCATION_MZONE,0,nil),x,0) end
 return false end
local D=(_G and _G.Duel) or Duel
local found,paying
for _,name in ipairs({{"CheckReleaseGroupCost","SelectReleaseGroupCost"}}) do
 local old=D[name]
 D[name]=function(tp,f,...)
  return old(tp,function(c,...) local before=paying paying=c local ok=not f or f(c,...) paying=before
   if ok and found then found[c]=true end return ok end,...) end
end
local function pays(x,se)
 if paying then return x==paying end
 local cost=se and se:GetCost()
 if not cost or D.IsChainSolving() then return false end
 local labels={{se:GetLabel()}} found={{}}
 cost(se,se:GetHandlerPlayer(),Group.CreateGroup(),0,0,nil,0,0,0)
 local ok=found[x] found=nil se:SetLabel(table.unpack(labels)) return ok end
local function tributed(x,c) return c:GetTributeRequirement()>0 and x:IsReleasable() end
for _,code in ipairs({{EFFECT_CANNOT_SUMMON,EFFECT_CANNOT_MSET,EFFECT_CANNOT_SPECIAL_SUMMON}}) do
 local l=Effect.GlobalEffect() l:SetType(EFFECT_TYPE_FIELD) l:SetCode(code) l:SetProperty(EFFECT_FLAG_PLAYER_TARGET) l:SetTargetRange(1,0)
 l:SetTarget(function(e,c,sump,sumtype,sumpos,top,se) if found then return false end local g=same(c) if #g==0 then return false end if #g>1 then return true end
  if code==EFFECT_CANNOT_SPECIAL_SUMMON then return not (used_up(g:GetFirst(),c,sumtype) or pays(g:GetFirst(),se)) end return not tributed(g:GetFirst(),c) end)
 Duel.RegisterEffect(l,0)
end
for _,code in ipairs({{EVENT_SUMMON_SUCCESS,EVENT_MSET,EVENT_SPSUMMON_SUCCESS}}) do
 local k=Effect.GlobalEffect() k:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) k:SetCode(code)
 k:SetOperation(function(e,tp,eg) local kept=Group.CreateGroup()
  for c in eg:Iter() do if c:IsControler(0) and (c:IsSummonType(SUMMON_TYPE_TRIBUTE) or c:IsSummonType(SUMMON_TYPE_RITUAL) or c:IsSummonType(SUMMON_TYPE_FUSION)) then kept:Merge(same(c)) end end
  kept:Sub(eg) if #kept>0 then --[[relic-hint]] Duel.SendtoGrave(kept,REASON_RULE) end end)
 Duel.RegisterEffect(k,0)
end
local function straight() local g=Duel.GetMatchingGroup(function(c) return c:GetLevel()>0 end,0,LOCATION_MZONE,0,nil)
 local by={{}} for c in aux.Next(g) do by[c:GetLevel()]=by[c:GetLevel()] or c end
 for low=1,13 do local run={{}} for lv=low,low+{STRAIGHT_LENGTH - 1} do if not by[lv] then run=nil break end run[#run+1]=by[lv]:GetCode() end
  if run then return run end end
 return nil end
local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_END)
e:SetOperation(function() if Duel.GetTurnPlayer()==0 then armed=straight()~=nil if armed then --[[relic-hint]] end return end
 if not armed then return end armed=false local run=straight() if run then Duel.Win(0,{STRAIGHT_WIN_REASON},"pieces",run) end end)
Duel.RegisterEffect(e,0) end"""


def sacrifices() -> str:
    """Sacrifices Must Be Made: at the end of each End Phase, after every other effect there and the hand size discard (user,
    2026-12-30), the turn player sends 1 card they control to the GY (by the rules, so nothing protects it), or loses when
    they control none. Both players' End Phases, once per Duel however many copies there are. The turn's end counts only
    after a real End Phase: when the opponent goes first, the player's turn 1 has every phase skipped but still ends, and
    the empty field lost the Duel at once (Discord, 2026-12-30).
    The card is sent while the End Phase still runs, so its own effect can trigger (Skull-Mark Ladybug, Sangan; user,
    2027-01-01): the core offers End Phase steps to the turn player first, so the step is registered for the other player
    and waits for the hand size discard; last-step.js lets it come after that player's own cards. If the step never came
    (the phase was cut short), the turn's end still does it.
    """
    return _once(
        "SR_SACRIFICES",
        f"""local ending,done=false,false
local function in_limit(p) local all={{Duel.GetPlayerEffect(p,EFFECT_HAND_LIMIT)}} local last=all[#all]
 local limit=last and last:GetValue() or {HAND_LIMIT} if type(limit)=="function" then limit=limit(last,p) end
 return Duel.GetFieldGroupCount(p,LOCATION_HAND,0)<=limit end
local function sacrifice() done=true local p=Duel.GetTurnPlayer() local g=Duel.GetFieldGroup(p,LOCATION_ONFIELD,0) --[[relic-hint]]
 if #g==0 then Duel.Win(1-p,{SACRIFICE_WIN_REASON},"none") return end
 Duel.Hint(HINT_SELECTMSG,p,HINTMSG_TOGRAVE) local s=g:Select(p,1,1,nil) Duel.SendtoGrave(s,REASON_RULE) end
local s=Effect.GlobalEffect() s:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) s:SetCode(EVENT_PHASE_START|PHASE_END)
s:SetOperation(function() ending,done=true,false end) Duel.RegisterEffect(s,0)
for other=0,1 do local q=Effect.GlobalEffect() q:SetDescription({LAST_STEP_DESC}) q:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) q:SetCode(EVENT_PHASE|PHASE_END)
 q:SetCondition(function() return ending and not done and Duel.GetTurnPlayer()==1-other and in_limit(1-other) end)
 q:SetOperation(sacrifice) Duel.RegisterEffect(q,other) end
local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_TURN_END)
e:SetCondition(function() return ending end)
e:SetOperation(function() ending=false if not done then sacrifice() end end)
Duel.RegisterEffect(e,0)""",
    )


def bonz_voyage() -> str:
    """Bonz Voyage: each of the player's Standby Phases, a face-up "Call of the Haunted" made outside the Deck takes a Spell &
    Trap Zone and a "Skull Servant" made outside the Deck is Special Summoned as its target, so the card's own script ties
    the two: when one is destroyed, so is the other (user, 2026-12-29). That "Call of the Haunted" is banished when it
    leaves the field. Needs a free zone for both.
    """
    return f"""do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_PHASE_START|PHASE_STANDBY)
e:SetCondition(function() return Duel.GetTurnPlayer()==0 and Duel.GetLocationCount(0,LOCATION_SZONE)>0 and Duel.GetLocationCount(0,LOCATION_MZONE)>0 end)
e:SetOperation(function(e) local call=Duel.CreateToken(0,{CALL_OF_THE_HAUNTED})
 local r=Effect.CreateEffect(call) r:SetType(EFFECT_TYPE_SINGLE) r:SetCode(EFFECT_LEAVE_FIELD_REDIRECT) r:SetProperty(EFFECT_FLAG_CANNOT_DISABLE) r:SetValue(LOCATION_REMOVED) call:RegisterEffect(r)
 --[[relic-hint]] if not Duel.MoveToField(call,0,0,LOCATION_SZONE,POS_FACEUP,true) then return end
 local skull=Duel.CreateToken(0,{SKULL_SERVANT})
 if Duel.SpecialSummonStep(skull,0,0,0,false,false,POS_FACEUP_ATTACK) then call:SetCardTarget(skull) end
 Duel.SpecialSummonComplete() end)
Duel.RegisterEffect(e,0) end
{haunted_damage()}"""


def haunted_damage() -> str:
    """Bonz Voyage's drawback: each "Call of the Haunted" of the player's that leaves the field costs them LP equal to the
    original ATK of the monster it Special Summoned. The ATK is noted before either card leaves, because the tie between
    them is gone afterwards. Once, however many copies of the relic there are.
    """
    return _once(
        "SR_HAUNTED_DAMAGE",
        f"""local owed={{}}
local function called(c) return c:IsFaceup() and c:GetOriginalCode()=={CALL_OF_THE_HAUNTED} end
local note=Effect.GlobalEffect() note:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) note:SetCode(EVENT_LEAVE_FIELD_P)
note:SetOperation(function() for c in Duel.GetMatchingGroup(called,0,LOCATION_SZONE,0,nil):Iter() do
 local tc=c:GetFirstCardTarget() if tc then owed[c]=math.max(0,tc:GetBaseAttack()) end end end)
Duel.RegisterEffect(note,0)
local pay=Effect.GlobalEffect() pay:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) pay:SetCode(EVENT_LEAVE_FIELD)
pay:SetOperation(function(e,tp,eg) for c in eg:Iter() do local atk=owed[c]
 if atk then owed[c]=nil if atk>0 then --[[relic-hint]] Duel.Damage(0,atk,REASON_EFFECT) end end end end)
Duel.RegisterEffect(pay,0)""",
    )


def reversed_duel() -> str:
    """Reversed Duel: battle damage that is not from a direct attack goes to the other player, both ways (EDOPro's
    Amazoness Swords Woman effect for both players; the core flips the damage once)."""
    return _once(
        "SR_REVERSED_DUEL",
        """local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD) e:SetCode(EFFECT_REFLECT_BATTLE_DAMAGE) e:SetProperty(EFFECT_FLAG_PLAYER_TARGET) e:SetTargetRange(1,1)
e:SetCondition(function() return Duel.GetAttackTarget()~=nil end) --[[relic-hint]]
Duel.RegisterEffect(e,0)""",
    )


def naughty_or_nice() -> str:
    """Naughty or Nice: one coin at the start of the Duel. Heads draws 2; Tails shuffles NAUGHTY_CARDS Stinkers cards made
    for this Duel into the Deck. NAUGHTY_CODES are those cards (fill below)."""
    return f"""do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS) e:SetCode(EVENT_STARTUP)
e:SetOperation(function(e) e:Reset() --[[relic-hint]] if Duel.TossCoin(0,1)==COIN_HEADS then Duel.Draw(0,{NICE_DRAW},REASON_RULE) return end
 local g=Group.CreateGroup() for _,code in ipairs({{NAUGHTY_CODES}}) do g:AddCard(Duel.CreateToken(0,code)) end
 if #g>0 then Duel.SendtoDeck(g,nil,SEQ_DECKSHUFFLE,REASON_RULE) Duel.ShuffleDeck(0) end end)
Duel.RegisterEffect(e,0) end"""


def effect(kind: str):
    """Lua for one of this file's shadow relics ('approved_<key>'), '' when it has none in a Duel, None for other kinds."""
    if not (kind.startswith("approved_") and "cursed_" + kind[9:] in CURSED_KEYS):
        return None
    return {
        "deck_master": deck_master,
        "lichs_mastery": lichs_mastery,
        "straight_field": straight_field,
        "sacrifices_must_be_made": sacrifices,
        "bonz_voyage": bonz_voyage,
        "reversed_duel": reversed_duel,
        "naughty_or_nice": naughty_or_nice,
    }.get(kind[9:], str)()


def fill(kind: str, lua: str, run: Run) -> str:
    """The run's values in a relic's Lua (passives.script): the Deck Master's card and Naughty or Nice's Stinkers cards
    (approved_relic_effects.junk_cards, with their own pick so the Junk curse's cards differ).
    """
    if kind == "approved_deck_master":
        return lua.replace("DECK_MASTER_CODE", str(int(run.get("deck_master") or 0)))
    if kind == "approved_naughty_or_nice":
        from approved_relic_effects import junk_cards

        codes = junk_cards(run, NAUGHTY_CARDS, "naughty")
        return lua.replace("NAUGHTY_CODES", ",".join(map(str, codes)))
    return lua


def after_curses(run: Run) -> str:
    """Lua passives.script adds after the curses: Lich's Mastery's first-Standby banish, once per copy."""
    import approved_relics as ar

    return "\n".join([lichs_banish()] * ar.copies(run, "cursed_lichs_mastery"))


# ---- the run -----------------------------------------------------------------------------------------------------------
def eligible(run: Run, key: str) -> bool:
    """Whether one of these may be offered to the run (approved_relics.eligible). Millennium Puzzlebox needs a character
    with its own pack, never Ryou Bakura, Copycat or the Dueling Engine (any loadout; user, 2026-12-26), and no Tag team.
    Deck Master and Disposable Cards need a Deck the player builds; Deck Master is not for Tag either.
    """
    from content import CHARACTERS, fixed_deck

    character = CHARACTERS[run.get("character", 0)]
    if key == PUZZLEBOX:
        return not (
            character.get("random_packs")
            or character.get("copycat")
            or character.get("engine_deck")
            or run.get("history_mode") == "tag"
        )
    if key == DECK_MASTER and run.get("history_mode") == "tag":
        return False  # its monster is picked from one Deck, and a Tag team shares relics (as Set It Up)
    if key in (DECK_MASTER, DISPOSABLE):
        return not (fixed_deck(run) or character.get("copycat"))
    return True


def settle(run: Run) -> None:
    """What these relics give when gained, however they were gained (cursed_relics.choose, Deal with the Devil, the debug
    code; prepare_duel catches any other way): Millennium Puzzlebox's copies once per owned copy
    (run['puzzlebox_given'] counts them), and the Deck Master pick while none is chosen (run['deck_master_pick'], the
    distinct monsters in the Deck; the client reads it too, choice-relics-ui.js)."""
    import approved_relics as ar

    owed = ar.copies(run, PUZZLEBOX) - int(run.get("puzzlebox_given", 0) or 0)
    for _ in range(max(0, owed)):
        run["pool"].extend(puzzlebox_cards(run))
        run["puzzlebox_given"] = int(run.get("puzzlebox_given", 0) or 0) + 1
    if ar.has(run, DECK_MASTER) and not run.get("deck_master"):
        cards = deck_monsters(run)
        if cards:
            run["deck_master_pick"] = dict(cards=cards)


def deck_monsters(run: Run):
    """The distinct monsters in the Deck, in Deck order."""
    import campaign as g

    pool = run.get("pool", [])
    cards = []
    for index in run.get("selected", []):
        cid = pool[index] if 0 <= index < len(pool) else None
        card = g.BY_ID.get(cid)
        if card and card["data"]["type"] & 1 and cid not in cards:
            cards.append(cid)
    return cards


def deck_master_choice(run: Run):
    """The waiting Deck Master pick (relics_dec9b.pending_choice), or None."""
    cards = (run.get("deck_master_pick") or {}).get("cards")
    return dict(kind="deck_master", cards=list(cards), left=1) if cards else None


def choose_deck_master(run: Run, card: int) -> None:
    """The player's Deck Master pick (relics_dec9b.choose)."""
    choice = deck_master_choice(run) or {}
    if card not in choice.get("cards", []):
        raise ValueError("Choose one of the cards shown.")
    run["deck_master"] = card
    run.pop("deck_master_pick", None)


def puzzlebox_cards(run: Run):
    """One copy of each different card the character's pack holds (its common and rare cards)."""
    from content import CHARACTERS, PACK_BY_ID

    pack = PACK_BY_ID.get(CHARACTERS[run.get("character", 0)].get("pack")) or {}
    return list(dict.fromkeys(pack.get("common", []) + pack.get("rare", [])))


def autopilot(run: Run) -> bool:
    """True while the CPU plays the player's Duels (Millennium Puzzlebox)."""
    import approved_relics as ar

    return ar.has(run, PUZZLEBOX)


def penalty(run: Run, tally: dict, events) -> None:
    """In a won Duel's payout: the Deck Master left the field, so the coin rewards are DECK_MASTER_PENALTY lower (never
    below 0, and the coins already owned are untouched; user, 2026-12-26)."""
    left = any(
        e.get("kind") == "relic_used" and e.get("relic") == DECK_MASTER_LEFT
        for e in events
    )
    if left and run.get("deck_master"):
        tally[DECK_MASTER_LINE] = -min(DECK_MASTER_PENALTY, max(0, sum(tally.values())))


def costs_one_coin(run: Run, kind: str) -> bool:
    """Disposable Cards: every single card, booster pack and starter Deck in the shop costs 1 coin (approved_relics.price)."""
    import approved_relics as ar

    return ar.has(run, DISPOSABLE) and kind in ("single", "pack", "deck")


def after_duel(run: Run, events, rng: Rng = random) -> None:
    """Disposable Cards: each card the player activated or Summoned (once per time) loses 1 copy from the card pool with
    DISPOSE_CHANCE, while it still has one. The removed cards go to run['disposed_cards'] for the victory window.
    """
    import approved_relics as ar

    run.pop("disposed_cards", None)
    if not ar.has(run, DISPOSABLE):
        return
    from mod_events import _remove_card

    removed = []
    for event in events:
        if event.get("kind") not in ("activate", "summon"):
            continue
        card = int(event.get("card") or 0)
        if card in run.get("pool", []) and rng.random() < DISPOSE_CHANCE:
            if _remove_card(run, card, deck_first=True):
                removed.append(card)
    if removed:
        run["disposed_cards"] = removed
