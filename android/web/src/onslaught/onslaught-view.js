// What a Draft Onslaught duel's screen is drawn from: a PvP duel view (tag-duel.js) on top of OnslaughtDuel, which runs
// the engine and the turn rules. The two engine sides are the current fight, and the players on them change, so
// screens ask by game seat (dice order): a player on the board sees the PvP view of their side; one sitting out
// or knocked out watches from the side they last had, with both hands and every face-down card hidden.
import { TagDuel, flipPerspective, seatLogs } from "../engine/tag-duel.js";
import { FieldKnowledge } from "../ai/field-knowledge.js";
import { M, L } from "../engine/duel.js";
import { countAction, createActions } from "./onslaught-actions.js";
import { BENCHES, OnslaughtDuel } from "./onslaught-duel.js";
import {
  canAttack,
  comingTurns,
  countdownTarget,
  nextFight,
  turnsUntil,
} from "./onslaught-turns.js";

// The core's process status for "run me again".
const CONTINUE = 2;
// Fights listed when the turn display is opened.
const TURNS_AHEAD = 6;
const OPENING_HAND = 5;
// What duel.js logDeckLook writes, with the player's name in place of "You" or "Opponent".
const DECK_LOOK = /^(.+?) · Looked at /;

export class OnslaughtView extends TagDuel {
  // `core` = an engine built with the patch of tools/onslaught_engine; `resources` = [engine data, card scripts] as loaded, not
  // patched (OnslaughtDuel patches what it needs).
  initOnslaught(core, [data, scripts]) {
    for (const card of Object.values(data))
      if (typeof card.race !== "bigint") card.race = BigInt(card.race);
    this.core = core;
    this.data = data;
    this.scripts = scripts;
    return this;
  }

  // `decks`, `names`, `faces` (character ids) and `numbers` (P1 to P4 in the room) are by game seat; `order` is the
  // turn order setting ("evenPairs", "pairs" or "circle"), `reader` the seat whose screen this is (takeScenes).
  startOnslaught({
    decks,
    names,
    faces = [],
    numbers = names.map((_, seat) => seat + 1),
    seed,
    order,
    turnLimit,
    startingLP = 8000,
    relicScripts,
    curses = [],
    reader = 0,
  }) {
    this.reader = reader;
    this.scenes = [];
    this.lastMoves = null;
    this.seatNames = names;
    this.seatFaces = faces;
    // How the duel log names each seat: with the player's number when two go by the same name.
    this.logPlayers = names.map((name, seat) => ({
      name:
        names.indexOf(name) === names.lastIndexOf(name)
          ? name
          : `${name} (P${numbers[seat]})`,
      number: numbers[seat],
    }));
    this.options = {
      decks,
      seed,
      order,
      turnLimit,
      startingLP,
      relicScripts,
      curses,
    };
    this.presentationKey = seed;
    this.pvp = true;
    this.team = false;
    this.humanSeats = [0, 1];
    this.activeSeats = [0, 0];
    this.responseNumber = 0;
    // The engine side each seat is on now or was last on: where they watch from.
    this.watchSide = names.map((_, seat) => +(seat === 1));
    this.shownSides = [0, 1];
    this.actions = createActions([...names.keys()]);
    this.tagNames = [];
    this.tagFaces = [];
    for (const side of this.shownSides) this.showSeat(side, side);
    return this.start(
      decks[0].main,
      decks[1].main,
      startingLP,
      startingLP,
      OPENING_HAND,
      seed,
    );
  }

  openDuel() {
    this.duel = new OnslaughtDuel({
      core: this.core,
      cardData: this.data,
      scripts: this.scripts,
      ...this.options,
      onWinSource: (won) => {
        this.winSource = won;
      },
    });
    this.h = this.duel.handle;
    this.endsAtZeroLP = false;
  }

  // One engine batch, with the turn rules applied: losses are the turn rules' business, and a player who
  // left is answered for.
  step() {
    const { duel } = this;
    if (duel.game.result) return { status: 0, messages: [] };
    const { status, messages, retry } = duel.process();
    const shown = messages.filter(
      (message) => message.type !== M.WIN && message.type !== M.RETRY,
    );
    if (duel.game.result) {
      this.finishGame();
      return { status: 0, messages: shown };
    }
    if (status !== 1) return { status, messages: shown };
    duel.waiting = { prompt: duel.prompt, retry };
    const answer = duel.ownAnswer();
    if (answer) {
      duel.respond(answer);
      return { status: CONTINUE, messages: shown };
    }
    // A refused answer from a player at the screen is theirs to hear about.
    return { status, messages: retry ? messages : shown };
  }

  finishGame() {
    this.finished = { type: M.WIN, player: 0, reason: 0 };
    this.pending = null;
  }

  onMessage(message) {
    // The first message after a turn began with other players: their board is ready.
    if (this.lastMoves) this.endScene();
    if (message.type === M.NEW_TURN) this.seatSides();
    countAction(
      this.actions,
      message,
      this.shownSides,
      (code) => Number(this.data[code]?.type) || 0,
    );
    super.onMessage(message);
    if (message.type === M.NEW_TURN) {
      // Resolve the seat before cues are flipped for a player or moved to an earlier board.
      const cue = this.visuals.findLast((visual) => visual.kind === "turn");
      cue.turnName = this.logPlayers[this.shownSides[message.player]].name;
    }
  }

  // A new turn may have changed who is on each side: move names and LP, and forget what was known about the side
  // whose player changed.
  seatSides() {
    const sides = [...this.duel.sides];
    if (sides.some((seat, side) => seat !== this.shownSides[side]))
      this.lastMoves = this.takeCues();
    for (const side of [0, 1]) {
      const seat = sides[side];
      this.watchSide[seat] = side;
      if (seat === this.shownSides[side]) continue;
      this.showSeat(side, seat);
      this.lp[side] = this.duel.turnStartLifePoints[seat];
      this.forgetSide(side);
    }
    this.shownSides = sides;
  }

  // What happened since the last call, in parts of { cues, board }: the cues play over the board on the screen, then the
  // part's board is drawn. A turn with other players on the board starts a new part, so the last moves of the old players
  // do not play on the new players' board, nor the new turn on the old one.
  takeScenes() {
    const cues = [...(this.lastMoves || []), ...this.takeCues()];
    this.lastMoves = null;
    return [
      ...this.scenes.splice(0),
      { cues, board: this.snapshotFor(this.reader) },
    ];
  }

  endScene() {
    // A question still noted here was answered by the rules themselves (step), and if the duel is already over in this
    // step, its last part says so.
    this.pending = null;
    const board = { ...this.snapshotFor(this.reader), finished: null };
    this.scenes.push({ cues: this.lastMoves, board });
    this.lastMoves = null;
  }

  takeCues() {
    return this.cuesFor(this.reader, this.visuals.splice(0));
  }

  // `seat`'s name and character belong to `side` of the board now.
  showSeat(side, seat) {
    this.tagNames[side] = [this.seatNames[seat]];
    this.tagFaces[side] = [this.seatFaces[seat]];
  }

  forgetSide(side) {
    this.fieldKnowledge = new FieldKnowledge();
    this.revealedHands = [{}, {}];
    this.revealedTop[side] = false;
    this.ordealKnown = [[], []];
    this.handSeen = null;
    for (const memory of [this.declaredCards, this.cardTurnCounts])
      for (const place of memory.keys())
        if (place.startsWith(`${side}:`)) memory.delete(place);
  }

  // The duel log names players: "You" and "Opponent" would mean someone else after the sides change. A turn's heading
  // names both, as who sits out changes too.
  addLog(text, codes = []) {
    const own = /^(Turn \d+ · )?You/.test(text);
    const side = own ? 0 : 1;
    const nameOn = (on) => this.logPlayers[this.shownSides[on]].name;
    const [turn] = /^Turn \d+ · /.exec(text) || [];
    // seatLogs would drop the names of looked-at cards here; logsFor decides who reads them.
    const line =
      own && !text.startsWith("You · ") ? seatLogs([text], 1)[0] : text;
    const named = turn
      ? `${turn}${nameOn(side)} vs ${nameOn(1 - side)}`
      : line.replace(/^You(?= · )|Opponent/, () => nameOn(side));
    super.addLog(named, codes);
  }

  // The log as `seat` reads it: only the player who looked at Deck cards reads their names (null: nobody does).
  logsFor(seat) {
    const own = this.logPlayers[seat]?.name;
    return this.logs.map((line) => {
      const [look, name] = DECK_LOOK.exec(line) || [];
      return look && name !== own ? `${name} · Looked at cards` : line;
    });
  }

  spectatorSnapshot(options) {
    const state = super.spectatorSnapshot(options);
    state.tag.ui.logs = this.logsFor(null);
    return state;
  }

  // The game seat that must answer, or null. (respondingSeat stays the engine side, as in any PvP duel.)
  get actorSeat() {
    const side = this.respondingSeat;
    return side === null || this.finished ? null : this.duel.sides[side];
  }

  respondFor(seat, number, response) {
    if (this.actorSeat !== seat) throw Error("Wait for your turn.");
    if (number !== this.responseNumber)
      throw Error("That choice is stale. Refresh the duel state.");
    const result = this.respond(
      this.respondingSeat === 1 ? flipPerspective(response) : response,
    );
    this.responseNumber++;
    return result;
  }

  // Takes `seat` out mid-duel (the hub's eliminate event), which counts as one step of the duel's history.
  leave(seat) {
    const { duel } = this;
    duel.leave(seat);
    this.responseNumber++;
    if (duel.game.result) return this.finishGame();
    if (!this.pending) return;
    duel.waiting = { prompt: duel.prompt, retry: false };
    const answer = duel.ownAnswer();
    if (!answer) return;
    duel.respond(answer);
    this.advance();
  }

  // The engine side `seat` is playing from, or null while sitting out or knocked out.
  boardSide(seat) {
    const side = this.duel.sideOf(seat);
    return BENCHES.includes(side) || !this.duel.game.alive[seat] ? null : side;
  }

  snapshotFor(seat) {
    const side = this.boardSide(seat);
    const state =
      side === null
        ? this.spectatorSnapshot({ side: this.watchSide[seat] })
        : this.pvpSnapshot(side);
    // pvpSnapshot speaks of the side; the screen's "you" is the seat.
    if (this.finished) {
      const [winners] = this.duel.game.result.places;
      state.finished = { ...this.finished, player: +!winners.includes(seat) };
    }
    state.tag.ui.logs = this.logsFor(seat);
    state.tag.onslaught = this.table(seat);
    return state;
  }

  // Everything about the players that the screen shows beside the board.
  table(seat) {
    const { game, lifePoints, lifePointHistory, sides } = this.duel;
    const ahead = game.result ? [] : comingTurns(game, TURNS_AHEAD);
    return {
      seat,
      names: this.seatNames,
      logPlayers: this.logPlayers,
      sides: [...sides],
      // The side drawn nearest to `seat`: their own, or where they were last.
      near: this.boardSide(seat) ?? this.watchSide[seat],
      lifePoints: [...lifePoints],
      lifePointHistory,
      alive: [...game.alive],
      turn: game.turn,
      turnLimit: game.turnLimit,
      order: game.order,
      current: [...game.fight],
      next: game.result ? null : nextFight(game),
      ahead,
      upIn: turnsUntil(game, seat),
      // Nobody once only two players are left.
      sittingOut: [...game.alive.keys()].filter(
        (s) => game.alive[s] && !game.fight.includes(s),
      ),
      canAttack: canAttack(game),
      suddenDeath: game.suddenDeath,
      reversing: game.reversing,
      countdownTarget: countdownTarget(game),
      result: game.result,
    };
  }

  // Cues belong to the players on the screen, whom a turn that is just beginning replaces (seatSides).
  cuesFor(seat, cues) {
    const side = this.shownSides.indexOf(seat);
    if (side >= 0 && this.duel.game.alive[seat])
      return super.cuesFor(side, cues);
    return this.spectatorCues(super.cuesFor(this.watchSide[seat], cues));
  }

  // The shared state every client must agree on, the benches and all players included.
  checksum() {
    let hash = super.checksum();
    const mix = (value) => {
      hash = Math.imul(hash ^ (value >>> 0), 16777619) >>> 0;
    };
    for (const value of [...this.duel.lifePoints, ...this.duel.sides])
      mix(value);
    for (const location of [L.DECK, L.HAND, L.GRAVE, L.REMOVED])
      for (const bench of BENCHES)
        mix(this.core.duelQueryCount(this.h, bench, location));
    return hash;
  }
}
