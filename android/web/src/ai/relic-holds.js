// Moves a relic makes a bad idea, for whichever seat owns it. After the policy picked its move, duel.js asks here; when the
// move is held, the policy chooses again from a menu without the held cards. A forced attack is never held. Each rule
// switches per seat (relicRule).
import { L, M, I, B } from "../engine/engine.js";
import { relicRule } from "./relic-play.js";
import { ruleFired } from "./human-rules.js";

const POS_FACEUP = 0x5,
  TYPE_TOKEN = 0x4000;

// A Fusion Monster keeps this share of its materials' ATK (or DEF): one body answers their removal worse than several, but
// wins battles they lose.
const FUSION_WORTH = 0.6;

const owns = (duel, side, key) =>
  (duel.aiModifiers?.activeRelics?.[side] || []).includes(key);
const field = (duel, side) => duel.query(side, L.MZONE).filter(Boolean);

// Kamikaze Attack spends the attacker for its ATK in damage. The damage is the same next turn, so a monster that rules the
// field stays as our defence until the burns together win (kamikazeLine in battle-planner.js); one they would destroy goes.
function kamikaze(duel, m, smart) {
  const p = m.player;
  if (
    m.type !== M.SELECT_BATTLECMD ||
    !(m.to_m2 || m.to_ep) ||
    !owns(duel, p, "cursed_kamikaze_attack")
  )
    return null;
  const mine = field(duel, p),
    total = m.attacks.reduce(
      (sum, a) =>
        sum + smart.burnDamage(duel.query(p, L.MZONE)[a.sequence]?.attack || 0),
      0,
    );
  if (total >= duel.lp[1 - p]) return null;
  const strongest = Math.max(
    0,
    ...field(duel, 1 - p)
      .filter((c) => c.position & POS_FACEUP)
      .map((c) => c.attack),
  );
  return (kind, c) => {
    if (kind !== "attacks") return false;
    const live = mine.find((x) => x.sequence === c.sequence);
    return (
      !!live &&
      !((duel.data?.[live.code]?.type || 0) & TYPE_TOKEN) &&
      live.attack > strongest
    );
  };
}

// Fusion Gate takes any monsters as Fusion Materials and Fusion Time needs no Spell Card, so a contact Fusion is always on
// offer: XYZ-Dragon Cannon took a 7400, a 5900 and a 3900 ATK monster. The new monster must be worth what it uses up.
function wildFusion(duel, m, smart) {
  const p = m.player;
  if (
    m.type !== M.SELECT_IDLECMD ||
    !(owns(duel, p, "fusion_gate") || owns(duel, p, "fusion_time"))
  )
    return null;
  const bodies = field(duel, p)
    .map((c) => Math.max(c.attack || 0, c.defense || 0))
    .sort((a, b) => a - b);
  return (kind, c) => {
    if (kind !== "special_summons" || c.location !== L.EXTRA) return false;
    const recipe = (duel.cards?.get?.(c.code)?.desc || "").split("\n")[0],
      materials = recipe.split(" + ").length;
    const spent = bodies
      .slice(0, materials)
      .reduce((sum, body) => sum + body, 0);
    return smart.projectedAttack(c) < spent * FUSION_WORTH;
  };
}

const HOLDS = { kamikaze, wildFusion };
const MENU_KEYS = {
  [M.SELECT_IDLECMD]: { [I.SELECT_SPECIAL_SUMMON]: "special_summons" },
  [M.SELECT_BATTLECMD]: { [B.SELECT_BATTLE]: "attacks" },
};

/** `(menu list name, card) => held` for a relic of the deciding seat that holds the chosen move, or null to go ahead. */
export function relicHolds(duel, m, decision, smartFor) {
  const kind = MENU_KEYS[m?.type]?.[decision?.action],
    chosen = kind && m[kind]?.[decision.index];
  if (!chosen || !duel.aiModifiers?.activeRelics?.[m.player]?.length)
    return null;
  for (const [name, rule] of Object.entries(HOLDS)) {
    if (!relicRule(duel, m.player, name + "Hold")) continue;
    const held = rule(duel, m, smartFor());
    if (!held?.(kind, chosen)) continue;
    ruleFired(duel, name + "Hold", m.player);
    return held;
  }
  return null;
}
