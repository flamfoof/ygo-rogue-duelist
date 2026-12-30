// The duel effects of the hex curses (onslaught-hex.js), as Lua that onslaught-duel.js loads as rules of the duel. They
// follow game/relics/passives.py and approved_relic_effects.py, which write the same curses for a solo run's player 0;
// here a curse follows a seat, whichever side it is on, and sleeps while that seat sits out. Junk is not here: its
// cards are put into the Deck before the duel (multiplayer/cloudflare/onslaught-hex.mjs).
import { SEATS_GLOBAL } from "./onslaught-scripts.js";

const ATK_LOSS = 200;
const BATTLE_DAMAGE_FACTOR = 1.5;
const TURN_DAMAGE = 100;
const FEWER_CARDS = 1;
const HAND_LIMIT = 6;
const HAND_LIMIT_CUT = 2;
const ACTIVATE_PRICE = 300;
const INFINITE_CARDS = 94163677; // card id of Infinite Cards: no hand limit while it is face-up

const globalEffect = (type, code, extra) =>
  `local e=Effect.GlobalEffect() e:SetType(${type}) e:SetCode(${code}) ${extra} Duel.RegisterEffect(e,0)`;
const continuous = "EFFECT_TYPE_FIELD|EFFECT_TYPE_CONTINUOUS";
const jammer = (kind) => (seat, count) => {
  const price = ACTIVATE_PRICE * count;
  return globalEffect(
    "EFFECT_TYPE_FIELD",
    "EFFECT_ACTIVATE_COST",
    `e:SetProperty(EFFECT_FLAG_PLAYER_TARGET) e:SetTargetRange(1,1)
e:SetTarget(function(e,te,tp) return cursed(tp,${seat}) and te:IsHasType(EFFECT_TYPE_ACTIVATE) and te:IsActiveType(${kind}) end)
e:SetCost(function(e,te,tp) return Duel.CheckLPCost(tp,${price}) end)
e:SetOperation(function(e,tp) Duel.PayLPCost(tp,${price}) end)`,
  );
};

// curse id -> (game seat, how many times it was cast on them) -> Lua.
const RULES = {
  frailty: (seat, count) =>
    globalEffect(
      "EFFECT_TYPE_FIELD",
      "EFFECT_UPDATE_ATTACK",
      `e:SetTargetRange(LOCATION_MZONE,LOCATION_MZONE)
e:SetTarget(function(e,c) return cursed(c:GetControler(),${seat}) end) e:SetValue(${-ATK_LOSS * count})`,
    ),
  exposed: (seat, count) =>
    globalEffect(
      continuous,
      "EVENT_PRE_BATTLE_DAMAGE",
      `e:SetCondition(function(e,tp,eg,ep) return cursed(ep,${seat}) end)
e:SetOperation(function(e,tp,eg,ep) Duel.ChangeBattleDamage(ep,math.floor(Duel.GetBattleDamage(ep)*${BATTLE_DAMAGE_FACTOR ** count})) end)`,
    ),
  tax: (seat, count) =>
    globalEffect(
      continuous,
      "EVENT_PHASE_START|PHASE_END",
      `e:SetCountLimit(1)
e:SetCondition(function() return cursed(Duel.GetTurnPlayer(),${seat}) end)
e:SetOperation(function() Duel.Damage(Duel.GetTurnPlayer(),${TURN_DAMAGE * count},REASON_EFFECT) end)`,
    ),
  // Every seat starts with the same hand in the engine, so the cursed player's card goes back the first time they are
  // on the field (the third player waits on the bench).
  short_handed: (seat, count) =>
    `local waiting=true ${globalEffect(
      continuous,
      "EVENT_PHASE_START|PHASE_DRAW",
      `e:SetOperation(function()
for p=0,1 do if waiting and cursed(p,${seat}) then waiting=false
local g=Duel.GetFieldGroup(p,LOCATION_HAND,0):RandomSelect(p,${FEWER_CARDS * count})
Duel.SendtoDeck(g,nil,SEQ_DECKSHUFFLE,REASON_RULE) end end end)`,
    )}`,
  hand_limiter: (seat, count) =>
    `for p=0,1 do ${globalEffect(
      "EFFECT_TYPE_FIELD",
      "EFFECT_HAND_LIMIT",
      `e:SetProperty(EFFECT_FLAG_PLAYER_TARGET) e:SetTargetRange(1,0) e:SetValue(${Math.max(0, HAND_LIMIT - HAND_LIMIT_CUT * count)})
e:SetCondition(function() return cursed(p,${seat}) and not Duel.IsExistingMatchingCard(function(c) return c:IsFaceup() and c:IsCode(${INFINITE_CARDS}) and not c:IsDisabled() end,0,LOCATION_ONFIELD,LOCATION_ONFIELD,1,nil) end)`,
    ).replace("Duel.RegisterEffect(e,0)", "Duel.RegisterEffect(e,p)")} end`,
  spell_jammer: jammer("TYPE_SPELL"),
  trap_jammer: jammer("TYPE_TRAP"),
};

// The Lua for `curses`, [{ seat (game seat), curse }]; "" if none of them is a rule.
export function curseRules(curses) {
  const counts = new Map();
  for (const { seat, curse } of curses) {
    if (!RULES[curse]) continue;
    const key = `${seat}:${curse}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  if (!counts.size) return "";
  const blocks = [...counts].map(([key, count]) => {
    const [seat, curse] = key.split(":");
    return `do ${RULES[curse](+seat, count)} end`;
  });
  return `do
local function cursed(p,seat)
  local sides=${SEATS_GLOBAL}[Duel.GetTurnCount()]
  return sides~=nil and sides[p+1]==seat
end
${blocks.join("\n")}
end`;
}
