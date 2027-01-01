// CPU rules from the "Watch CPU duel" flags of Dec 26 and 27: a deck builder wrote down, card by card, how the CPU should play eight
// community decks (D.D. Warrior Lady, Manawyddan, Granmarg, Dinosaur Extinction Event, Bone Tower, Blast Magician, Cats Chasing a
// Bird, A Peculiar Trio). smart_policy.js asks deckNotes() before its own rules; duel.js uses the two hand filters below.
// Later flag rounds (last: Dec 30) added their rules here too.
// Every rule can be switched off per seat for the ON/OFF deck sims: e.cpuReviewRules[rule] = [seat0, seat1].

const PHASE_MAIN1 = 0x04,
  PHASE_BATTLE_STEP = 0x10,
  PHASE_BATTLE_START = 0x08,
  PHASE_MAIN2 = 0x100,
  PHASE_END = 0x200;
const TYPE_MONSTER = 0x1,
  TYPE_RITUAL = 0x80;
const TYPE_SPELL = 0x2,
  TYPE_NORMAL = 0x10,
  TYPE_EFFECT = 0x20,
  TYPE_EQUIP = 0x40000,
  TYPE_FIELD = 0x80000;
const FACEUP_ATTACK = 0x1;
// Scores on the scale of activationValue: below 0 means "do not", 60 to 150 "do it now".
const NO = -1;
const URGENT = 130;
const OFFERING_VALUE = 88;
// Added to a target's score so the noted card is always the pick, or never is while another card can be chosen.
const FIRST_PICK = 5000000;
const LAST_PICK = -5000000;
// Added to the loss of discarding a card the notes never discard.
const KEEP_IN_HAND = 6000;

const ENVOY = "Black Luster Soldier - Envoy of the Beginning";
const MARSHMALLON = "Marshmallon";
const BONE_TOWER = "Soul-Absorbing Bone Tower";
const POSITION_LOCKS = ["Gravity Bind", "Level Limit - Area B"];
// Removal that banishes, or sends away for good, a monster Giant Rex would simply come back from.
const BANISHING_REMOVAL = new Set([
  "Bottomless Trap Hole",
  "Dark Core",
  "Chaos Sorcerer",
]);
// Ultimate Offering on their turn: Monarchs that answer their strongest monster, and the small monsters worth a free body.
const MONSTER_MONARCHS = [
  "Zaborg the Thunder Monarch",
  "Raiza the Storm Monarch",
  "Caius the Shadow Monarch",
];
const OFFERING_BODIES = [
  "Cyber Jar",
  "Dandylion",
  "Peten the Dark Clown",
  "Giant Rex",
];
const OFFERING_LP_FLOOR = 1000;
const MONARCH_ATTACK = 2400;
// Spells whose boost only helps in a battle: Set before the Battle Phase they cannot be used in it.
const BATTLE_BOOST_SPELLS = ["Rush Recklessly", "Limiter Removal"];
const BLAST_REVIVALS = ["Monster Reborn", "Premature Burial", "Soul Charge"];

const BACK_ROW_REMOVAL = ["Mystical Space Typhoon", "Dust Tornado"];
// Equip Spells that revived the monster they are on: destroyed, they take it with them.
const REVIVING_EQUIPS = ["Premature Burial"];
// Added to a monster Penguin Soldier returns when it can still attack this turn: more than a stronger one that is done.
const STILL_ATTACKS = 20000;

// ATK (and DEF) the small Equip Spells give.
const SMALL_EQUIPS = {
  "Steel Shell": 400,
  "Power of Kaishin": 300,
  "Stim-Pack": 700,
};
// The Equip Spells for one Type that give 300 ATK and DEF.
const TYPE_WEAPON_BONUS = 300;
const TYPE_WEAPONS = new Set([
  "Silver Bow and Arrow",
  "Legendary Sword",
  "Beast Fangs",
  "Book of Secret Arts",
  "Dragon Treasure",
  "Dark Energy",
  "Violet Crystal",
  "Laser Cannon Armor",
  "Electro-Whip",
  "Vile Germs",
  "Power of Kaishin",
  "Raise Body Heat",
  "Machine Conversion Factory",
  "Mystical Moon",
  "Follow Wind",
]);
// A Normal Monster weaker than this is not worth half our LP while they are high (Solemn Judgment).
const SOLEMN_WORTHY_ATTACK = 1900;
const SOLEMN_HIGH_LP = 4000;
// A direct attack that costs at most this share of our LP can go through while a stronger attacker still waits.
const SMALL_HIT_SHARE = 0.25;
// ATK divided by this only breaks ties between target scores.
const ATTACK_TIE_BREAK = 100;
// Bounce effects that let the CPU choose the monster.
const BOUNCES = new Set(["Hane-Hane", "Penguin Soldier"]);
const FUSILIER = "Fusilier Dragon, the Dual-Mode Beast";
// Spells that target a monster to turn it or stop it; Frontier Wiseman negates and destroys them when that is a Warrior.
const TARGETING_SPELLS = new Set([
  "Enemy Controller",
  "Book of Moon",
  "Soul Taker",
  "Offerings to the Doomed",
  "Tribute to the Doomed",
]);

// Cards that may bring themselves back from the Graveyard, most of them for a cost. Necrovalley negates all of them.
const GRAVE_RETURNS = new Set([
  "Sinister Serpent",
  "Twin-Headed Behemoth",
  "Manticore of Darkness",
  "Return Zombie",
  "Vampire's Curse",
  "Axe of Despair",
  "Horn of Light",
  "Malevolent Nuzzler",
  "Orb of Yasaka",
  "Archfiend of Gilfer",
]);

// Is this rule on for the player in seat `p`?
export function deckNoteOn(e, p, rule) {
  const value = e?.cpuReviewRules?.[rule];
  return (Array.isArray(value) ? value[p] : value) !== false;
}

// Has this player's copy of the card activated its effect this turn? (duel.js counts every activation.)
function activatedThisTurn(e, player, code) {
  return !!e.activationCounts?.get(`${e.turn}:${player}:${code}`);
}

// Has this player activated the card at any time in the Duel?
export function activatedThisDuel(e, player, code) {
  return [...(e.activationCounts?.keys() || [])].some((key) =>
    key.endsWith(`:${player}:${code}`),
  );
}

// Monsters the CPU keeps in the hand for now: neither Normal Summoned nor Set.
export function noteKeepsInHand(duel, card, player, L) {
  const cardName = duel.name(card.code);
  const cards = (seat, zone) => duel.query(seat, zone).filter(Boolean);
  const names = (seat, zone) => cards(seat, zone).map((x) => duel.name(x.code));
  // Raiza's effect is mandatory: with no card of theirs to return it takes one of ours.
  if (
    cardName === "Raiza the Storm Monarch" &&
    deckNoteOn(duel, player, "raizaNeedsTarget")
  )
    return (
      !cards(1 - player, L.MZONE).length && !cards(1 - player, L.SZONE).length
    );
  // Black Dragon's Chick is a 800 ATK body: held behind another monster or Metal Reflect Slime, unless it can bring out the
  // Red-Eyes Black Dragon in the hand.
  if (
    cardName === "Black Dragon's Chick" &&
    deckNoteOn(duel, player, "chickWaits")
  )
    return (
      !names(player, L.HAND).includes("Red-Eyes Black Dragon") &&
      (cards(player, L.MZONE).length > 0 ||
        [...names(player, L.HAND), ...names(player, L.SZONE)].includes(
          "Metal Reflect Slime",
        ))
    );
  return false;
}

// Is a Ritual Monster or Ritual Spell left in this player's Deck?
function ritualInDeck(duel, player, L) {
  return duel
    .query(player, L.DECK)
    .some((x) => x && (duel.data[x.code]?.type || 0) & TYPE_RITUAL);
}

// Monsters that are only ever Summoned face-up, never Set.
export function noteNeverSet(duel, card, player, L) {
  const cardName = duel.name(card.code);
  return (
    (cardName === BONE_TOWER && deckNoteOn(duel, player, "boneTowerFaceUp")) ||
    (cardName === "Dark Magician of Chaos" &&
      deckNoteOn(duel, player, "chaosMagicianFaceUp")) ||
    // Its search needs a Normal or Flip Summon (flag 8552a641).
    (cardName === "Manju of the Ten Thousand Hands" &&
      deckNoteOn(duel, player, "manjuFaceUp") &&
      ritualInDeck(duel, player, L))
  );
}

// Marshmallon is a wall: it only turns to Attack Position when its attack ends the duel (flag 2fd8ee4e).
export function noteStaysInDefense(duel, monster, player) {
  return (
    !!monster &&
    !(monster.position & FACEUP_ATTACK) &&
    duel.name(monster.code) === MARSHMALLON &&
    (monster.attack ?? 0) < duel.lp[1 - player] &&
    deckNoteOn(duel, player, "marshmallonWall")
  );
}

// The rules smart_policy.js asks while it scores a decision. `board` holds its view of the field for the CPU in seat `p`.
export function deckNotes(board) {
  const { e, p, L, q, name, data, atk, face, enabled, race, same } = board;
  const { own, enemy, hand, grave, back, theirBack } = board;
  const { prompt, fusionReady, removalAffects } = board;
  const on = (rule) => deckNoteOn(e, p, rule);
  const isMonster = (c) => !!(data(c).type & TYPE_MONSTER);
  const holds = (cards, cardName) => cards.some((x) => name(x) === cardName);
  const inDeck = (cardName, zone = L.DECK) =>
    q(p, zone).some((x) => x && name(x) === cardName);
  const inPlay = [...hand, ...own, ...back];
  // The Battle Phase can still be conducted this turn.
  const beforeBattle = () =>
    e.player === p && e.phase === PHASE_MAIN1 && prompt?.to_bp === true;
  const otherLinks = () => (e.activeChain || []).length > 0;

  // Giant Rex comes back when it is banished, once per turn: banishing it only pays once that effect is used up.
  function rexReturns(c) {
    return (
      on("giantRexReturns") &&
      name(c) === "Giant Rex" &&
      c.location === L.MZONE &&
      face(c) &&
      !activatedThisTurn(e, c.controller ?? 1 - p, c.code)
    );
  }
  // A face-up Necrovalley negates every effect that moves a card out of the Graveyard.
  const graveLocked = () =>
    [...back, ...theirBack].some(
      (x) => face(x) && !x.is_disabled && name(x) === "Necrovalley",
    );
  const wastedRemoval = (effectName, target) =>
    BANISHING_REMOVAL.has(effectName) && rexReturns(target);

  // The Manawyddan deck: Red-Eyes Fusions out of Polymerization.
  function redEyesFusionDeck() {
    return (
      ["Meteor Black Dragon", "King Dragun"].some((fusion) =>
        inDeck(fusion, L.EXTRA),
      ) &&
      ["Black Dragon's Chick", "Masked Dragon"].some(
        (piece) => holds([...inPlay, ...grave], piece) || inDeck(piece),
      )
    );
  }

  function trunadeWaits() {
    if (!redEyesFusionDeck()) return false;
    const ownUp = (cardName) =>
      back.some((x) => face(x) && name(x) === cardName);
    const jarPlay =
      own.some((x) => !face(x) && name(x) === "Morphing Jar") &&
      theirBack.length >= 2;
    return !(
      fusionReady() ||
      jarPlay ||
      ownUp("Premature Burial") ||
      ownUp("Call of the Haunted") ||
      own.some((x) => face(x) && name(x) === "The Dark - Hex-Sealed Fusion") ||
      (holds(hand, "Red-Eyes Darkness Dragon") &&
        own.some((x) => face(x) && name(x) === "Red-Eyes Black Dragon"))
    );
  }

  // Ultimate Offering: Mobius misses nothing when it starts its own chain, and Juragedo is a hand trap, not a Normal Summon.
  function offeringWasted() {
    const summons = hand.filter(isMonster);
    if (!summons.length) return false;
    const useful = summons.filter(
      (x) =>
        name(x) !== "Juragedo" &&
        !(otherLinks() && name(x) === "Mobius the Frost Monarch"),
    );
    return !useful.length;
  }

  // The monster Ultimate Offering should bring out on their turn, or null: a Monarch whose effect has something to hit when one of
  // our small monsters can be its Tribute, else a wall or Giant Rex on an empty field.
  function offeringPick() {
    if (e.player === p || e.inDamageStep || e.lp[p] <= OFFERING_LP_FLOOR)
      return null;
    const battle = [PHASE_BATTLE_START, PHASE_BATTLE_STEP].includes(e.phase),
      ending = e.phase === PHASE_END;
    if (!battle && !ending) return null;
    if (!own.length)
      return OFFERING_BODIES.find((body) => holds(hand, body)) || null;
    // Not over the effect of a Monarch of ours that is already on the chain.
    if ((e.activeChain || []).some((x) => x.player === p)) return null;
    const tribute = own.some(
      (x) => atk(x) < MONARCH_ATTACK && (face(x) || name(x) !== "Cyber Jar"),
    );
    if (!tribute) return null;
    const strongest = [...enemy]
      .filter(face)
      .sort((a, b) => atk(b) - atk(a))[0];
    if (strongest && own.every((x) => atk(x) < atk(strongest))) {
      const answer = MONSTER_MONARCHS.find(
        (monarch) =>
          holds(hand, monarch) &&
          !(monarch === "Caius the Shadow Monarch" && rexReturns(strongest)) &&
          removalAffects(
            hand.find((x) => name(x) === monarch),
            strongest,
            monarch,
            {
              destroy: monarch === "Zaborg the Thunder Monarch",
              targeting: true,
            },
          ),
      );
      if (answer) return answer;
    }
    if (!ending) return null;
    if (theirBack.length && holds(hand, "Mobius the Frost Monarch"))
      return "Mobius the Frost Monarch";
    if (
      [...enemy, ...theirBack].some((x) => !face(x)) &&
      holds(hand, "Granmarg the Rock Monarch")
    )
      return "Granmarg the Rock Monarch";
    return q(1 - p, L.HAND).length &&
      holds(hand, "Thestalos the Firestorm Monarch")
      ? "Thestalos the Firestorm Monarch"
      : null;
  }

  function hauntedWaits(chain) {
    if (!holds(inPlay, "Polymerization")) return false;
    if (!redEyesFusionDeck()) return false;
    const attacked = chain && e.attackCard?.controller === 1 - p && !own.length;
    return !attacked && !(e.player === p && e.phase === PHASE_MAIN1);
  }

  const blastInGrave = (theirs) =>
    holds(grave, "Blast Magician") ||
    (theirs && holds(q(1 - p, L.GRAVE).filter(Boolean), "Blast Magician"));
  const blastOut = () =>
    own.some((x) => enabled(x) && name(x) === "Blast Magician");

  // Our own Field Spell is on the chain: when it resolves, their face-up Field Spell leaves anyway (flag 8e79bcdf).
  const ourFieldResolves = () =>
    (e.activeChain || []).some(
      (link) =>
        link.player === p &&
        (data(link).type & (TYPE_SPELL | TYPE_FIELD)) ===
          (TYPE_SPELL | TYPE_FIELD),
    );
  const leavesAnyway = (x) =>
    x.controller !== p &&
    face(x) &&
    !!(data(x).type & TYPE_FIELD) &&
    ourFieldResolves();

  // Dust Barrier on their side: every face-up Normal Monster is unaffected by our Spells.
  const dustBarrierGuards = () =>
    on("dustBarrier") &&
    theirBack.some((x) => enabled(x) && name(x) === "Dust Barrier");

  // A Normal Monster that beats nothing on their all face-up field, while each of theirs beats it, is Set: in Attack Position
  // it would only cost us battle damage (flag 5dd2ba80: Witty Phantom facing Suijin).
  const outclassed = (c) =>
    on("outclassedSet") &&
    c.location === L.HAND &&
    !!(data(c).type & TYPE_NORMAL) &&
    enemy.length > 0 &&
    enemy.every(
      (x) =>
        face(x) &&
        !!(x.position & FACEUP_ATTACK) &&
        atk(x) > (data(c).attack ?? 0),
    ) &&
    !hand.some((x) => data(x).type & TYPE_EQUIP);

  // Paralyzing Potion only stops attacks: on a monster in Defense Position it does nothing yet (flag b344c8c7).
  const potionWasted = (x) =>
    on("potionOnAttackers") && !(x.position & FACEUP_ATTACK);

  // Mirror Wall halves the attacker's ATK. A Defense Position monster that is destroyed all the same costs us no LP, so the
  // Trap and its 2000 LP upkeep would buy nothing (flag 15b4dabe).
  const mirrorWallWasted = (guard) =>
    on("mirrorWallSaves") && !(guard.position & FACEUP_ATTACK);

  // Their Frontier Wiseman destroys our Spell that targets this Warrior (flag of Dec 30: Enemy Controller on Sasuke).
  const wisemanGuards = (x) =>
    x?.controller === 1 - p &&
    face(x) &&
    race(x) === "Warrior" &&
    enemy.some((guard) => enabled(guard) && name(guard) === "Frontier Wiseman");
  // Summoned without Tributes its ATK is halved; face-down and up again it has all of it back (flag of Dec 30).
  const halvedFusilier = (x) =>
    x?.controller === 1 - p &&
    face(x) &&
    name(x) === FUSILIER &&
    atk(x) < data(x).attack;
  const badTarget = (effectName, x) =>
    (on("wisemanGuards") &&
      TARGETING_SPELLS.has(effectName) &&
      wisemanGuards(x)) ||
    (on("bookKeepsHalved") &&
      effectName === "Book of Moon" &&
      halvedFusilier(x));
  // After our attacks a small Equip Spell helps only if its monster then stands up to their strongest one (flag of Dec 30:
  // Power of Kaishin made Water Girl 1550 ATK in front of Blue-Eyes White Dragon).
  const equipTooSmall = (cardName) => {
    const bonus = SMALL_EQUIPS[cardName];
    const threat = Math.max(0, ...enemy.filter(face).map((x) => atk(x)));
    return (
      bonus > 0 &&
      threat > 0 &&
      own
        .filter(face)
        .every(
          (x) =>
            (x.position & FACEUP_ATTACK ? atk(x) : (x.defense ?? 0)) + bonus <
            threat,
        )
    );
  };
  // Their face-up Mirror Wall halves our attacker, which then loses the battle (itch.io, Dec 30).
  const halvedAttackLoses = (attacker, target) => {
    if (!on("mirrorWallLoses") || !target || !face(target)) return false;
    if (!theirBack.some((x) => enabled(x) && name(x) === "Mirror Wall"))
      return false;
    const guard =
      target.position & FACEUP_ATTACK ? atk(target) : (target.defense ?? 0);
    return Math.floor(atk(attacker) / 2) < guard;
  };
  // Nothing left to gain from a second Creature Swap: all we could hand over is what the first one brought (flag of Dec 30).
  const swapsBack = () => own.length > 0 && own.every((x) => x.owner === 1 - p);

  // A monster of theirs we took that hangs on their reviving Equip Spell: our Heavy Storm would destroy it before it attacks
  // (flag 649e0a98: Change of Heart on Dark Magician for lethal, then Heavy Storm on its Premature Burial).
  const borrowedOnEquip = () =>
    theirBack.some(
      (x) =>
        face(x) &&
        REVIVING_EQUIPS.includes(name(x)) &&
        own.some((mine) => same(x.equipCard || x.equip_card, mine)),
    );
  const activatedByName = (cardName) =>
    [...q(p, L.GRAVE), ...back].some(
      (x) => x && name(x) === cardName && activatedThisTurn(e, p, x.code),
    );
  const links = () => (e.activeChain || []).filter((x) => !x.inactive);
  // The CPU goes first on turn 2 of the engine when it starts the Duel: no attack is allowed then.
  const noAttackYet = () =>
    e.turn <= 1 || (e.aiModifiers?.firstPlayer === 1 && e.turn === 2);
  // Their Normal Summon of a plain, small monster (flag 7d0ff474: 4000 LP for a 1500 ATK Dragon).
  const plainSummon = () => {
    if (e.chainDepth || e.lp[p] <= SOLEMN_HIGH_LP) return false;
    const summoned = enemy.filter((x) =>
      (e.lastSummoned || []).some((card) => same(x, card)),
    );
    return (
      summoned.length > 0 &&
      summoned.every(
        (x) =>
          face(x) &&
          !!(data(x).type & TYPE_NORMAL) &&
          atk(x) < SOLEMN_WORTHY_ATTACK,
      ) &&
      enemy.reduce((sum, x) => sum + atk(x), 0) < e.lp[p]
    );
  };
  // Their small Equip Spell that changes no battle against the monsters we have (flag 32e617df: Mystical Space Typhoon on
  // Silver Bow and Arrow).
  const harmlessWeapon = () => {
    const link = links().at(-1);
    if (link?.player !== 1 - p || !TYPE_WEAPONS.has(e.name(link.code)))
      return false;
    const worn = enemy.find((x) =>
      (link.targets || []).some((target) => same(x, target)),
    );
    if (!worn || atk(worn) + TYPE_WEAPON_BONUS >= e.lp[p]) return false;
    return own.every((x) => {
      const stat =
        !face(x) || !(x.position & FACEUP_ATTACK) ? (x.defense ?? 0) : atk(x);
      return stat < atk(worn) || stat > atk(worn) + TYPE_WEAPON_BONUS;
    });
  };
  // A small direct attack while a stronger attacker still waits (flag 55d630a7: Book of Moon on a 900 ATK Mask of Darkness
  // with D.D. Warrior Lady to come).
  const smallHitFirst = () => {
    const attacker = enemy.find((x) => same(x, e.attackCard));
    if (e.player === p || !attacker || e.attackTarget || own.length)
      return false;
    return (
      atk(attacker) <= e.lp[p] * SMALL_HIT_SHARE &&
      enemy.some(
        (x) =>
          face(x) &&
          !!(x.position & FACEUP_ATTACK) &&
          !x.attack_disabled &&
          !(x.attack_count > 0) &&
          atk(x) > atk(attacker),
      )
    );
  };
  // Every Ritual Monster in the hand has no effect and loses to their strongest monster in either position (flag 1b1cf38f:
  // three cards for a 1900 ATK Dokurorider facing 2300).
  const ritualLoses = () => {
    const rituals = hand.filter(
      (x) => isMonster(x) && !!(data(x).type & TYPE_RITUAL),
    );
    const threat = Math.max(0, ...enemy.filter(face).map((x) => atk(x)));
    return (
      rituals.length > 0 &&
      rituals.every(
        (x) =>
          !(data(x).type & TYPE_EFFECT) &&
          Math.max(data(x).attack ?? 0, data(x).defense ?? 0) < threat,
      )
    );
  };
  // Score for activating `c`, or undefined when the notes say nothing about it now.
  function activation(c, chain) {
    const cardName = name(c);
    if (
      c.location === L.GRAVE &&
      GRAVE_RETURNS.has(cardName) &&
      on("graveLocked") &&
      graveLocked()
    )
      return NO;
    if (
      chain &&
      BACK_ROW_REMOVAL.includes(cardName) &&
      on("fieldLeavesAnyway") &&
      theirBack.some(leavesAnyway) &&
      theirBack.every(leavesAnyway)
    )
      return NO;
    if (cardName === "Overpowering Eye" && on("noAttackYet") && noAttackYet())
      return NO;
    if (
      cardName === "Solemn Judgment" &&
      chain &&
      on("solemnKeepsLp") &&
      plainSummon()
    )
      return NO;
    if (
      chain &&
      BACK_ROW_REMOVAL.includes(cardName) &&
      on("harmlessWeapon") &&
      harmlessWeapon()
    )
      return NO;
    if (
      cardName === "Book of Moon" &&
      chain &&
      on("smallHitFirst") &&
      smallHitFirst()
    )
      return NO;
    if (
      !chain &&
      data(c).type & TYPE_SPELL &&
      data(c).type & TYPE_RITUAL &&
      on("ritualLoses") &&
      ritualLoses()
    )
      return NO;
    if (
      cardName === "Heavy Storm" &&
      on("stormKeepsBorrowed") &&
      beforeBattle() &&
      borrowedOnEquip()
    )
      return NO;
    // Raigeki in the same hand clears their side and keeps ours; when it is not worth it, neither is Dark Hole.
    if (
      cardName === "Dark Hole" &&
      !chain &&
      own.length > 0 &&
      on("raigekiFirst") &&
      (prompt?.activates || []).some((x) => name(x) === "Raigeki")
    )
      return NO;
    if (
      c.location === L.HAND &&
      e.player === p &&
      e.phase === PHASE_MAIN2 &&
      on("smallEquips") &&
      equipTooSmall(cardName)
    )
      return NO;
    if (
      cardName === "Creature Swap" &&
      on("swapOnce") &&
      activatedThisTurn(e, p, c.code) &&
      swapsBack()
    )
      return NO;
    // In their attack the attacker is the target that matters.
    if (
      TARGETING_SPELLS.has(cardName) &&
      chain &&
      e.player !== p &&
      e.attackCard &&
      badTarget(
        cardName,
        enemy.find((x) => same(x, e.attackCard)),
      )
    )
      return NO;
    // Waboku already keeps our monsters and LP safe this turn (flag b0403d0a).
    if (
      cardName === "Mirror Wall" &&
      on("oneBattleTrap") &&
      activatedByName("Waboku")
    )
      return NO;
    if (cardName === "Giant Trunade" && on("trunadeWaits") && trunadeWaits())
      return NO;
    if (
      cardName === "Call of the Haunted" &&
      on("hauntedWaits") &&
      hauntedWaits(chain)
    )
      return NO;
    // The monsters it brings back are banished again at the End Phase, and a Giant Rex that already came back stays banished.
    if (
      cardName === "Return from the Different Dimension" &&
      on("returnAfterRex") &&
      e.phase === PHASE_END
    ) {
      const rex = q(p, L.MZONE).find((x) => x && name(x) === "Giant Rex");
      if (rex && activatedThisTurn(e, p, rex.code)) return NO;
    }
    // Juragedo destroys nothing of theirs while our own Cyber Jar is about to flip and clear the field.
    if (
      cardName === "Juragedo" &&
      c.location === L.HAND &&
      on("juragedoWaits") &&
      own.some(
        (x) => same(x, e.attackTarget) && !face(x) && name(x) === "Cyber Jar",
      )
    )
      return NO;
    if (
      cardName === "Ultimate Offering" &&
      on("offeringTargets") &&
      back.some((x) => same(x, c) && face(x)) &&
      offeringWasted()
    )
      return NO;
    if (
      cardName === "Ultimate Offering" &&
      chain &&
      on("offeringTheirTurn") &&
      back.some((x) => same(x, c) && face(x)) &&
      offeringPick()
    )
      return OFFERING_VALUE;
    // Blast Magician returns at once, and with it on the field every Spell activated is one more Spell Counter.
    if (
      BLAST_REVIVALS.includes(cardName) &&
      !chain &&
      on("blastRevival") &&
      (blastInGrave(cardName === "Monster Reborn") ||
        (cardName !== "Soul Charge" && blastOut()))
    )
      return URGENT;
    return undefined;
  }

  // Added to the score of `cand` as a target or pick of `effectName`.
  function targetBias(effectName, cand) {
    const cardName = name(cand);
    if (badTarget(effectName, enemy.find((x) => same(x, cand)) || cand))
      return LAST_PICK;
    if (
      rexReturns(cand) &&
      cand.controller !== p &&
      (BANISHING_REMOVAL.has(effectName) ||
        effectName === "Caius the Shadow Monarch")
    )
      return LAST_PICK;
    if (
      BACK_ROW_REMOVAL.includes(effectName) &&
      cand.location === L.SZONE &&
      leavesAnyway(cand) &&
      on("fieldLeavesAnyway")
    )
      return LAST_PICK;
    // Its cost asks for a Fish of ours, its target prompt for any card: ours only when nothing of theirs is offered (771162df).
    if (
      effectName === "Fish Depth Charge" &&
      cand.controller === p &&
      on("depthChargeTheirs") &&
      (prompt?.selects || []).some((x) => x.controller === 1 - p)
    )
      return LAST_PICK;
    // On their turn the monster that can still attack goes back first, not one that already did (Discord, Dec 29).
    if (
      effectName === "Penguin Soldier" &&
      e.player !== p &&
      e.phase >= PHASE_BATTLE_START &&
      e.phase < PHASE_MAIN2 &&
      cand.location === L.MZONE &&
      cand.controller !== p &&
      cand.position & FACEUP_ATTACK &&
      !(cand.attack_count > 0) &&
      on("penguinStopsAttackers")
    )
      return STILL_ATTACKS;
    // A Spirit that has attacked goes back to the hand by itself (Discord, Dec 30: Hane-Hane on Asura Priest).
    if (
      BOUNCES.has(effectName) &&
      cand.location === L.MZONE &&
      cand.controller !== p &&
      cand.attack_count > 0 &&
      own.every((x) => name(x) === effectName) &&
      on("spiritsLeave") &&
      e.spiritReturns?.(cand)
    )
      return LAST_PICK;
    // Two monsters of equal worth: the discard goes for the one with more ATK (flag 2f661ec6: Yellow Gadget over Drillago).
    if (
      effectName === "Tribute to the Doomed" &&
      cand.location === L.MZONE &&
      cand.controller !== p &&
      face(cand) &&
      on("doomedByAttack")
    )
      return atk(cand) / ATTACK_TIE_BREAK;
    if (
      BLAST_REVIVALS.includes(effectName) &&
      cand.location === L.GRAVE &&
      cardName === "Blast Magician" &&
      on("blastRevival")
    )
      return FIRST_PICK;
    if (
      effectName === "Gold Sarcophagus" &&
      cand.location === L.DECK &&
      on("sarcophagusPicks") &&
      !holds(inPlay, cardName) &&
      (cardName === "Blast Magician" || (cardName === ENVOY && envoyDeck()))
    )
      return FIRST_PICK;
    if (
      effectName === "Book of Life" &&
      cand.location === L.GRAVE &&
      cand.controller === p &&
      cardName === BONE_TOWER &&
      on("bookOfLifeTower") &&
      (back.some((x) => face(x) && name(x) === "DNA Surgery") ||
        own.some((x) => face(x) && race(x) === "Zombie") ||
        POSITION_LOCKS.some((lock) => holds([...hand, ...back], lock)))
    )
      return FIRST_PICK;
    if (
      effectName === "Ultimate Offering" &&
      cand.location === L.HAND &&
      on("offeringTheirTurn") &&
      cardName === offeringPick()
    )
      return FIRST_PICK;
    if (
      effectName === "Ultimate Offering" &&
      cand.location === L.HAND &&
      on("offeringTargets") &&
      (cardName === "Juragedo" ||
        (cardName === "Mobius the Frost Monarch" &&
          (e.activeChain || []).length > 1))
    )
      return LAST_PICK;
    return 0;
  }

  function envoyDeck() {
    return ["D.D. Warrior Lady", "Primal Seed"].some(
      (cardName) => holds(inPlay, cardName) || inDeck(cardName),
    );
  }

  // Added to the loss of discarding `c`.
  function discardLoss(c) {
    const cardName = name(c);
    return on("notedDiscards") &&
      (cardName === "Blast Magician" || (cardName === ENVOY && envoyDeck()))
      ? KEEP_IN_HAND
      : 0;
  }

  // False when the Spell or Trap `c` should not be Set now.
  function setAllowed(c) {
    const cardName = name(c);
    // Their Gigantes destroys every Spell and Trap on the field when it is destroyed by battle.
    if (
      on("gigantesSets") &&
      beforeBattle() &&
      enemy.some((x) => enabled(x) && name(x) === "Gigantes")
    )
      return false;
    if (cardName === "Inferno Tempest" && on("tempestSet") && beforeBattle())
      return false;
    if (
      BATTLE_BOOST_SPELLS.includes(cardName) &&
      on("boostSets") &&
      beforeBattle()
    )
      return false;
    // Spirit Barrier and Astral Barrier already keep our weak monsters and our LP safe.
    if (
      cardName === "Human-Wave Tactics" &&
      on("humanWaveSet") &&
      ["Spirit Barrier", "Astral Barrier"].every((barrier) =>
        back.some((x) => face(x) && name(x) === barrier),
      )
    )
      return false;
    return !(
      cardName === "Ultimate Offering" &&
      on("secondOffering") &&
      back.some((x) => name(x) === cardName)
    );
  }

  // Cat's Ear Tribe makes the original ATK of a monster that attacks it 200, so only a monster with an ATK boost on top beats it:
  // it stays in Attack Position while none of theirs is above its printed ATK.
  // A monster with Opti-Camouflage Armor attacks directly, which it can only do in Attack Position (flags 599e7441, 503434ae).
  function staysInAttack(c) {
    if (
      on("camouflageAttacks") &&
      back.some(
        (x) =>
          enabled(x) &&
          name(x) === "Opti-Camouflage Armor" &&
          same(x.equipCard || x.equip_card, c),
      )
    )
      return true;
    return (
      name(c) === "Cat's Ear Tribe" &&
      on("catsStayUp") &&
      enabled(c) &&
      enemy.every((x) => !face(x) || atk(x) <= (data(x).attack ?? 0))
    );
  }

  // Marshmallon is Set, never Normal Summoned (flag 8a867e6f): its burn needs an attack on it while it is face-down.
  function preferSet(c) {
    return name(c) === MARSHMALLON && on("marshmallonWall");
  }

  // The Set of Spirit Reaper that replaces another Summon or Set: with no Cyber Jar or Morphing Jar #2 to Set and their
  // monster the strongest, the Bone Tower deck wants its wall first.
  function reaperSet(sets) {
    if (!on("reaperFirst")) return -1;
    if (!holds(inPlay, BONE_TOWER) && !inDeck(BONE_TOWER)) return -1;
    if (["Cyber Jar", "Morphing Jar #2"].some((jar) => holds(sets, jar)))
      return -1;
    const strongest = (cards) =>
      Math.max(-1, ...cards.filter(face).map((x) => atk(x)));
    if (!enemy.length || strongest(own) > strongest(enemy)) return -1;
    return sets.findIndex((x) => name(x) === "Spirit Reaper");
  }

  // True when Messenger of Peace's upkeep should go unpaid: another copy in the hand gives Blast Magician its counter.
  function dropMessenger() {
    return (
      on("messengerUpkeep") && holds(hand, "Messenger of Peace") && blastOut()
    );
  }

  return {
    activation,
    mirrorWallHalves: () =>
      on("mirrorWallHalves") &&
      theirBack.some((x) => enabled(x) && name(x) === "Mirror Wall"),
    halvedAttackLoses,
    targetBias,
    discardLoss,
    setAllowed,
    staysInAttack,
    preferSet,
    reaperSet,
    dropMessenger,
    wastedRemoval,
    dustBarrierGuards,
    tokenStaysUntaken: () => on("untributable"),
    keepsOwnField: () => on("ownFieldStays"),
    visibleBeforeSet: () => on("visibleBeforeSet"),
    outclassed,
    potionWasted,
    mirrorWallWasted,
  };
}
