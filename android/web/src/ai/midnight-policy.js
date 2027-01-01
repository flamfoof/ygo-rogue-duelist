// CPU decisions for Midnight Games. Uses public board state and the CPU's own cards only.
const CARD = {
  wolf: 190000600,
  name: 190000602,
  cuckoo: 190000603,
  cheater: 190000604,
  sandman: 190000605,
  crown: 190000608,
  rps: 190000609,
  truth: 190000610,
  dip: 190000611,
  auction: 190000612,
  parcel: 190000613,
  tug: 190000614,
  race: 190000615,
  promise: 190000616,
  simon: 190000617,
  fall: 190000618,
  follow: 190000619,
  finders: 190000620,
  doOver: 190000621,
  chairs: 190000622,
  continues: 190000623,
  admit: 190000624,
  scoop: 190000625,
  darts: 190000626,
  costume: 190000627,
  train: 190000628,
  hunt: 190000629,
  finale: 190000630,
  ticket: 190000631,
  haunted: 190000632,
  encore: 190000633,
};

const FESTIVAL = 0xf50;
const VISIBLE = 5;
const ATTACK_POSITION = 1;
const SPELL = 2;
const REMOVAL = 80;
const DEVELOP = 45;
const HOLD = -1;
const TICKET_PRICE = 1000;
const PARCEL_DAMAGE = 2000;
const EARLY_BID = 1500;
const MIN_DECK_FOR_DRAW = 5;
const GHOST_TRAIN_FIELD_LIMIT = 3;
const FINALE_MIN_CARDS = 3;
const FINALE_DAMAGE = 500;
const MAX_SMALL_LEVEL = 4;
const DESCRIPTION_BITS = 20n;
const OPTION_MASK = (1n << DESCRIPTION_BITS) - 1n;
const OPTION_HASH = 0x9e3779b9;
const ATK = (c) => c.attack || 0;
const faceup = (c) => c.position & VISIBLE;
const attacking = (c) => c.position & ATTACK_POSITION;
const atkSum = (cards) =>
  cards.filter(faceup).reduce((sum, c) => sum + ATK(c), 0);
const maxAtk = (cards) => Math.max(0, ...cards.filter(faceup).map(ATK));
const isFestival = (engine, c) =>
  engine.data[c.code]?.setcodes?.includes(FESTIVAL);
const hand = (engine, player, L) =>
  engine.query(player, L.HAND).filter(Boolean);
const optionsCode = (value) => Number(BigInt(value ?? 0) >> DESCRIPTION_BITS);
const optionIndex = (value) => Number(BigInt(value) & OPTION_MASK);

export function midnightActivation(
  engine,
  p,
  L,
  candidate,
  own,
  enemy,
  theirBack,
  chain,
) {
  const code = candidate.code;
  if (code < CARD.cuckoo || code > CARD.encore) return undefined;
  const ownLP = engine.lp[p];
  const enemyLP = engine.lp[1 - p];
  switch (code) {
    case CARD.cheater:
      return DEVELOP;
    case CARD.sandman:
      return enemy.some(faceup) ? REMOVAL : HOLD;
    case CARD.crown:
      return own.some(faceup) ? DEVELOP : HOLD;
    case CARD.rps:
      return DEVELOP;
    case CARD.truth:
      return DEVELOP;
    case CARD.dip: {
      const held =
        hand(engine, p, L).length - Number(candidate.location === L.HAND);
      const theirs = hand(engine, 1 - p, L).length;
      return theirs > held ? DEVELOP : HOLD;
    }
    case CARD.auction:
      return ownLP > EARLY_BID * 2 ? DEVELOP : HOLD;
    case CARD.parcel:
      return ownLP > PARCEL_DAMAGE && enemyLP < ownLP ? DEVELOP : HOLD;
    case CARD.tug:
      return atkSum(own) > atkSum(enemy) ? DEVELOP : HOLD;
    case CARD.race:
      return maxAtk(enemy) > Math.min(...own.filter(faceup).map(ATK))
        ? DEVELOP
        : HOLD;
    case CARD.promise:
      return own.length === 0 || maxAtk(own) < maxAtk(enemy) ? DEVELOP : HOLD;
    case CARD.simon:
      return enemy.some(attacking) ? DEVELOP : HOLD;
    case CARD.fall:
      return chain && engine.player !== p && enemy.some(attacking)
        ? REMOVAL
        : HOLD;
    case CARD.follow:
      return ownLP > EARLY_BID &&
        (faceup(candidate) ||
          hand(engine, p, L).some((c) => engine.data[c.code]?.level))
        ? DEVELOP
        : HOLD;
    case CARD.finders:
      return DEVELOP;
    case CARD.doOver: {
      const start = engine.turnStartLP;
      if (!start) return undefined;
      const swing = start[p] - ownLP - (start[1 - p] - enemyLP);
      return swing > 0 ? REMOVAL : HOLD;
    }
    case CARD.chairs:
      return enemy.length > own.length ? DEVELOP : HOLD;
    case CARD.continues:
      return faceup(candidate) ||
        engine.query(p, L.GRAVE).some((c) => c && isFestival(engine, c))
        ? DEVELOP
        : HOLD;
    case CARD.admit:
      return DEVELOP;
    case CARD.scoop:
      return engine.query(p, L.DECK).length >= MIN_DECK_FOR_DRAW
        ? DEVELOP
        : HOLD;
    case CARD.darts:
      return theirBack.length ? REMOVAL : HOLD;
    case CARD.costume:
      return own.some((c) => faceup(c) && (c.defense || 0) > ATK(c)) ||
        enemy.some((c) => faceup(c) && ATK(c) > (c.defense || 0))
        ? DEVELOP
        : HOLD;
    case CARD.train:
      return own.length < GHOST_TRAIN_FIELD_LIMIT &&
        (!enemy.length || !engine.query(p, L.GRAVE).filter(Boolean).length)
        ? DEVELOP
        : HOLD;
    case CARD.hunt:
      return own.length >= enemy.length ? DEVELOP : HOLD;
    case CARD.finale:
      return engine
        .query(p, L.GRAVE)
        .filter((c) => c && isFestival(engine, c) && c.code !== code).length >=
        FINALE_MIN_CARDS || enemyLP <= FINALE_DAMAGE
        ? REMOVAL
        : HOLD;
    case CARD.ticket:
      return REMOVAL;
    case CARD.haunted:
      return enemy.some(
        (c) =>
          attacking(c) && (engine.data[c.code]?.level || 0) <= MAX_SMALL_LEVEL,
      )
        ? REMOVAL
        : DEVELOP;
    case CARD.encore:
      return DEVELOP;
    default:
      return undefined;
  }
}

export function midnightChoice(engine, m, M, R, L, own, enemy) {
  if (m.type === M.SELECT_EFFECTYN && m.code === CARD.cheater) {
    const toss = engine.lastToss === "coin" ? engine.lastCoin : engine.lastDice;
    const own = toss?.player === m.player;
    const results = toss?.results || [];
    // The Cheater gets ATK either way. Save its one reroll for a result that hurts its controller.
    let yes = false;
    if (toss?.code === CARD.darts)
      yes =
        results.length > 0 &&
        (own ? results.every((r) => !r) : results.filter(Boolean).length >= 2);
    if (toss?.code === CARD.scoop || toss?.code === CARD.wolf)
      yes =
        results.length > 0 &&
        (own
          ? results.every((r) => Number(r) <= 2)
          : results.every((r) => Number(r) >= 5));
    if (toss?.code === CARD.haunted)
      yes =
        results.length > 0 &&
        (own
          ? results.every((r) => Number(r) >= 5)
          : results.every((r) => Number(r) <= 2));
    if (toss?.code === CARD.parcel)
      yes = results.length > 0 && Boolean(results[0]) === own;
    return { type: R.SELECT_EFFECTYN, yes };
  }
  if (
    m.type !== M.SELECT_OPTION &&
    m.type !== M.ANNOUNCE_NUMBER &&
    m.type !== M.SELECT_YESNO
  )
    return null;
  const p = m.player;
  const source = engine.resolvingChain || engine.effect?.code;
  const code =
    optionsCode(
      m.description ?? (m.type === M.SELECT_OPTION ? m.options[0] : 0),
    ) || source;
  const randomIndex = (size) =>
    ((engine.reasoningSeed ^ Math.imul(engine.turn + p, OPTION_HASH)) >>> 0) %
    size;
  if (m.type === M.ANNOUNCE_NUMBER && m.options.length) {
    if (code === CARD.name)
      return { type: R.ANNOUNCE_NUMBER, value: randomIndex(m.options.length) };
    if (code === CARD.auction) {
      const budget = Math.min(EARLY_BID, Math.floor(engine.lp[p] / 5));
      const value = m.options.reduce(
        (best, amount, i) =>
          Number(amount) <= budget && Number(amount) > Number(m.options[best])
            ? i
            : best,
        0,
      );
      return { type: R.ANNOUNCE_NUMBER, value };
    }
    if (code === CARD.follow)
      return { type: R.ANNOUNCE_NUMBER, value: m.options.length - 1 };
  }
  if (m.type === M.SELECT_OPTION && m.options.length) {
    const labels = m.options.map(optionIndex);
    let value;
    if (code === CARD.rps) value = randomIndex(labels.length);
    if (code === CARD.truth)
      value = labels.indexOf(maxAtk(own) >= maxAtk(enemy) ? 1 : 0);
    if (code === CARD.simon) {
      const want =
        engine.player === p
          ? enemy.some((c) => faceup(c) && c.defense < ATK(c))
            ? 0
            : 1
          : 2;
      value = labels.indexOf(want);
    }
    if (value !== undefined)
      return { type: R.SELECT_OPTION, index: Math.max(0, value) };
  }
  if (m.type === M.SELECT_YESNO) {
    if (code === CARD.scoop)
      return {
        type: R.SELECT_YESNO,
        yes:
          hand(engine, p, L).length <= 3 &&
          engine.query(p, L.DECK).length >= MIN_DECK_FOR_DRAW,
      };
    if (code === CARD.ticket) {
      const prior = engine.activeChain?.findLast((c) => c.code !== CARD.ticket);
      const useful = prior && engine.data[prior.code]?.type & SPELL;
      return {
        type: R.SELECT_YESNO,
        yes: Boolean(useful && engine.lp[p] > TICKET_PRICE * 3),
      };
    }
  }
  return null;
}
