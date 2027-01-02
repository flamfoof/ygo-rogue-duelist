// Draft Onslaught on the duel engine (prototype): one duel for three or four players. The engine needs the patch in
// tools/onslaught_engine. Its two sides are the current fight and the others wait on its benches; this module
// keeps the turn rules (onslaught-turns.js) and the engine in step. It only reads messages and passes answers on: the
// caller decides every choice.
import {
  OcgDuelMode,
  OcgLocation,
  OcgMessageType as M,
  OcgPosition,
  OcgProcessResult,
} from "../../vendor/package/dist/index.js";
import { chainScript } from "../engine/chain-compat.js";
import { trapReturnCompatibility } from "../engine/trap-return-compat.js";
import {
  COUNTDOWN_GLOBAL,
  SEATS_GLOBAL,
  onslaughtScript,
  seatLpCapRules,
  seatRules,
} from "./onslaught-scripts.js";
import { curseRules } from "./onslaught-curses.js";
import {
  reversalRequest,
  reversalRules,
  reversalState,
  reversalWatchers,
} from "./onslaught-reversal.js";
import { parseWinSource, winSourceRules } from "../engine/win-source.js";
import { battleLockRules } from "../engine/prompt-sources.js";
import { statCapRules } from "../engine/stat-cap.js";
import {
  canReverse,
  countdownTarget,
  createGame,
  eliminate,
  eliminationReward,
  endTurn,
  isOnBoard,
  nextFight,
  reverseOrder,
  settleLifePoints,
  winByCard,
} from "./onslaught-turns.js";
import { leaverAnswer } from "./onslaught-leaver.js";

// The engine's player values for its benches (the second only with four players), and for "no player" (and a drawn
// duel).
export const BENCHES = [4, 6];
const NO_SIDE = 2;
const OPENING_HAND = 5;
const DEFAULT_LP = 8000;
// The core's MSG_WIN reasons for losing by LP and by drawing from an empty Deck; card wins use others.
const LOSS_REASONS = [1, 2];

// aux.GlobalCheck registers a card's game-wide watchers: those belong to the duel, not to whoever sits on side 0.
const GLOBAL_WATCHERS = `
local check=Auxiliary.GlobalCheck
function Auxiliary.GlobalCheck(s,func)
  return check(s,function(...)
    Debug.SetGlobalScope(true)
    func(...)
    Debug.SetGlobalScope(false)
  end)
end`;

// The engine itself only bars attacks on turn 1.
const attackBan = (turns) => `
local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD)
e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
e:SetCode(EFFECT_CANNOT_BP)
e:SetTargetRange(1,1)
e:SetReset(RESET_PHASE+PHASE_END,${turns})
Duel.RegisterEffect(e,0)`;

// Nothing of the player on `side` can be activated for the rest of the turn.
const activationBan = (side) => `
local e=Effect.GlobalEffect()
e:SetType(EFFECT_TYPE_FIELD)
e:SetProperty(EFFECT_FLAG_PLAYER_TARGET)
e:SetCode(EFFECT_CANNOT_ACTIVATE)
e:SetTargetRange(1,0)
e:SetValue(aux.TRUE)
e:SetReset(RESET_PHASE+PHASE_END)
Duel.RegisterEffect(e,${side})`;

export class OnslaughtDuel {
  // `decks` = [{ main, extra }] for each of the three or four seats, already shuffled; `scripts` and `cardData` as engine.js has
  // them; `setup(duel)` runs before the duel starts, to place cards.
  constructor({ core, cardData, scripts, decks, seed, setup, ...options }) {
    this.core = core;
    this.scripts = scripts;
    this.cardData = cardData;
    this.game = createGame({ ...options, players: decks.length });
    const startingLP = options.startingLP ?? DEFAULT_LP;
    // The seat on each engine side, and the seat on each bench.
    this.sides = [0, 1];
    this.benches = [...decks.keys()].slice(this.sides.length);
    this.lifePoints = decks.map(() => startingLP);
    // Every player's LP as each turn began, for the duel log: [0] is turn 1.
    this.lifePointHistory = [];
    this.errors = [];
    // What card scripts asked the driver for since the last look (onslaught-reversal.js).
    this.requests = [];
    this.messages = [];
    this.planned = null;
    this.pendingReward = null;
    // Seats out of the game whose cards the engine has taken away.
    this.cleared = [];
    // Refusals of the answer being made up for a player who left.
    this.refusals = 0;
    this.started = false;
    this.waiting = null;
    const player = {
      startingLP,
      startingDrawCount: OPENING_HAND,
      drawCountPerTurn: 1,
    };
    // The duel's cards are the Decks', which decides the form chain.lua needs.
    const deckTypes = decks
      .flatMap(({ main, extra = [] }) => [...main, ...extra])
      .map((code) => cardData[code]?.type);
    this.handle = core.createDuel({
      flags: OcgDuelMode.MODE_MR1 ?? OcgDuelMode.MODE_GOAT,
      seed: [BigInt(seed), 17n, 71n, 31n],
      team1: player,
      team2: player,
      cardReader: (code) => cardData[code] || null,
      scriptReader: (path) => {
        const name = path.split("/").pop();
        if (!scripts[name]) return null;
        if (name === "chain.lua") return chainScript(scripts[name], deckTypes);
        return onslaughtScript(name, scripts[name]);
      },
      // win-source.js reports the winning cards through this channel; those lines are not errors.
      errorHandler: (type, text) => {
        const won = parseWinSource(text);
        const request = reversalRequest(text);
        if (won) options.onWinSource?.(won);
        else if (request) this.requests.push(request);
        else this.errors.push(String(text));
      },
    });
    if (!this.handle) throw new Error("The engine could not create the duel");
    this.load(decks, setup, options);
  }

  load(decks, setup, options) {
    const {
      attackBanTurns = this.game.attackBanTurns,
      relicScripts = [],
      curses = [],
    } = options;
    for (const name of ["constant.lua", "utility.lua"])
      this.core.loadScript(this.handle, name, this.scripts[name]);
    this.lua("Debug.EnableRotation()");
    this.lua(GLOBAL_WATCHERS);
    this.lua(seatRules);
    this.lua(reversalRules);
    this.seatTurn(1, this.sides, this.sides[0], this.benches);
    decks.forEach(({ main, extra = [] }, seat) => {
      const side = this.sideOf(seat);
      for (const code of main) this.addCard(side, code, OcgLocation.DECK);
      for (const code of extra) this.addCard(side, code, OcgLocation.EXTRA);
    });
    setup?.(this);
    this.loadRelics(relicScripts);
    this.core.startDuel(this.handle);
    this.lua("Debug.SetGlobalScope(true)");
    for (const script of [
      trapReturnCompatibility,
      seatLpCapRules,
      winSourceRules,
      battleLockRules,
      statCapRules,
      reversalWatchers,
      curseRules(curses),
    ])
      this.lua(script);
    if (attackBanTurns > 0) this.lua(attackBan(attackBanTurns));
    this.lua("Debug.SetGlobalScope(false)");
  }

  // Each seat's relics (draft_relics.onslaught_setup). The engine moves a seat's effects with it and switches them
  // off on a bench, so a script loads once, while its seat is on a side.
  loadRelics(scripts) {
    scripts.forEach((script, seat) => {
      if (!script) return;
      const bench = BENCHES[this.benches.indexOf(seat)];
      const swap = bench ? `Debug.SwapBench(1,${bench})` : "";
      if (swap) this.lua(swap);
      this.lua(script);
      if (swap) this.lua(swap);
    });
  }

  // Records for the scripts which seat is on each side in turn `turn`, and which one takes it.
  seatTurn(turn, sides, actor, benches) {
    const sitting = benches.map((seat, i) => `[${BENCHES[i] + 1}]=${seat}`);
    this.lua(
      `${SEATS_GLOBAL}[${turn}]={${sides.join(",")},actor=${actor},${sitting.join(",")}}`,
    );
  }

  lua(script) {
    this.core.loadScript(this.handle, "onslaught.lua", script);
  }

  addCard(side, code, location, sequence = 0, position) {
    this.core.duelNewCard(this.handle, {
      code,
      team: side,
      duelist: 0,
      controller: side,
      location,
      sequence,
      position: position ?? OcgPosition.FACEDOWN_DEFENSE,
    });
  }

  // The engine side `seat` is on, one of BENCHES while sitting out.
  sideOf(seat) {
    const side = this.sides.indexOf(seat);
    return side < 0 ? BENCHES[this.benches.indexOf(seat)] : side;
  }

  seatOn(side) {
    return this.sides[side] ?? this.benches[BENCHES.indexOf(side)];
  }

  // The cards of `seat` in one location, as the engine reports them.
  cards(seat, location, flags) {
    return this.core.duelQueryLocation(this.handle, {
      controller: this.sideOf(seat),
      location,
      flags,
    });
  }

  reverse() {
    this.game = reverseOrder(this.game);
    this.plan();
  }

  canReverse() {
    return canReverse(this.game);
  }

  // Does what card scripts asked for while the engine ran.
  applyRequests() {
    for (const { kind, value, side } of this.requests.splice(0)) {
      if (kind === "sitter-lp") this.changeLifePoints(side, value);
      else if (this.canReverse()) this.reverse();
    }
  }

  // The engine's numbers of the living players who sit out.
  sitters() {
    return this.benches
      .filter((seat) => this.game.alive[seat])
      .map((seat) => this.sideOf(seat));
  }

  // Who is on the sides and benches next turn, and the bench each side changes places with.
  nextPlaces(next) {
    const sides = [...this.sides];
    const benches = [...this.benches];
    const entering = next.filter((seat) => !sides.includes(seat));
    const swaps = this.sides.map((seat, side) => {
      if (next.includes(seat)) return NO_SIDE;
      const bench = benches.indexOf(entering.shift());
      sides[side] = benches[bench];
      benches[bench] = seat;
      return BENCHES[bench];
    });
    return { sides, benches, swaps };
  }

  // Tells the engine what to do when the next turn starts: who changes places, who takes the turn.
  plan() {
    if (this.game.result) return;
    this.lua(`${COUNTDOWN_GLOBAL}=${countdownTarget(this.game)}`);
    this.lua(reversalState(this.game, this.sitters()));
    const next = nextFight(this.game);
    const { sides, benches, swaps } = this.nextPlaces(next);
    // Benches whose players just went out, as the engine adds them up: 1 for the first, 2 for the second.
    const eliminated = benches.reduce(
      (sum, seat, i) =>
        this.game.alive[seat] || this.cleared.includes(seat)
          ? sum
          : sum + 2 ** i,
      0,
    );
    const rewarded = sides.indexOf(this.pendingReward);
    this.planned = { sides, benches };
    this.seatTurn(this.game.turn + 1, sides, next[0], benches);
    this.lua(
      `Debug.Rotate(${swaps.join(",")},${sides.indexOf(next[0])},${rewarded < 0 ? NO_SIDE : rewarded},${eliminated})`,
    );
  }

  // A turn started: the engine has made the planned change.
  startTurn() {
    if (this.started) {
      this.sides = this.planned.sides;
      this.benches = this.planned.benches;
      this.game = endTurn(this.game, this.lifePoints);
      this.cleared = this.benches.filter((seat) => !this.game.alive[seat]);
    }
    this.started = true;
    // What the screen needs as this turn begins, before anything in it changes.
    this.turnStartLifePoints = [...this.lifePoints];
    this.lifePointHistory.push(this.turnStartLifePoints);
    this.pendingReward = null;
    this.plan();
  }

  lose(winningSide, reason) {
    const losingSides = winningSide === NO_SIDE ? [0, 1] : [1 - winningSide];
    // A player who already left can no longer win or lose.
    const out = losingSides
      .map((side) => this.sides[side])
      .filter((seat) => this.game.alive[seat]);
    if (!LOSS_REASONS.includes(reason) && winningSide !== NO_SIDE) {
      const winner = this.sides[winningSide];
      if (this.game.alive[winner]) this.game = winByCard(this.game, winner);
      return;
    }
    if (!out.length) return;
    const rewards = out.map((seat) => eliminationReward(this.game, seat, out));
    this.pendingReward = rewards.find((seat) => seat !== null) ?? null;
    this.game = eliminate(this.game, out);
    this.silence(out);
    this.plan();
  }

  // The turn goes on after a knockout, but the cards of the players who are out no longer activate.
  silence(seats) {
    if (this.game.result) return;
    for (const seat of seats) this.lua(activationBan(this.sideOf(seat)));
  }

  // Takes `seat` out in the middle of the duel (out of turn time, surrender, or gone). Call it at the same step on
  // every client, while the engine waits for an answer. Their remaining prompts are answered for them, which ends their
  // own turn, and their cards leave when the next turn starts.
  leave(seat) {
    if (this.game.result || !this.game.alive[seat]) return;
    const onBoard = isOnBoard(this.game, seat);
    const reward = eliminationReward(this.game, seat);
    this.game = eliminate(this.game, [seat]);
    if (this.game.result) return;
    if (onBoard) {
      this.pendingReward = reward;
      this.silence([seat]);
    }
    this.plan();
  }

  // The answer the duel gives by itself to the question it waits on, or null to ask its player.
  ownAnswer() {
    const { prompt, retry } = this.waiting;
    if (!retry) this.refusals = 0;
    if (this.game.alive[this.seatOn(prompt.player)]) return null;
    return leaverAnswer(prompt, this.refusals++, this.cardData);
  }

  changeLifePoints(side, lifePoints) {
    const seat = this.seatOn(side);
    this.lifePoints[seat] = Math.max(0, lifePoints);
    this.game = settleLifePoints(this.game, this.lifePoints);
  }

  read(message) {
    if (message.type === M.NEW_TURN) return this.startTurn();
    if (message.type === M.WIN)
      return this.lose(message.player, Number(message.reason));
    const before = () => this.lifePoints[this.seatOn(message.player)];
    if (message.type === M.DAMAGE || message.type === M.PAY_LPCOST)
      this.changeLifePoints(message.player, before() - message.amount);
    if (message.type === M.RECOVER)
      this.changeLifePoints(message.player, before() + message.amount);
    if (message.type === M.LPUPDATE)
      this.changeLifePoints(message.player, message.lp);
  }

  // Runs the engine until it needs an answer or the game is over. Returns { prompt, retry } or { result }.
  // Until respond() is called the same answer comes back: the engine must not run on without one, or it reads the
  // previous response again.
  run() {
    for (;;) {
      if (this.game.result) return { result: this.game.result };
      if (this.waiting) {
        const answer = this.ownAnswer();
        if (!answer) return this.waiting;
        this.respond(answer);
      }
      const { status, retry } = this.process();
      if (this.game.result) return { result: this.game.result };
      if (status === OcgProcessResult.END) throw new Error("The duel ended");
      if (status !== OcgProcessResult.WAITING) continue;
      this.waiting = { prompt: this.prompt, retry };
    }
  }

  // One run of the engine: reads its messages and keeps the prompt it stopped at. Stops reading once the game is over.
  process() {
    const status = this.core.duelProcess(this.handle);
    const messages = this.core.duelGetMessage(this.handle);
    let retry = false;
    for (const message of messages) {
      this.messages.push(message);
      if (message.type === M.RETRY) retry = true;
      else this.read(message);
      if (this.game.result) break;
    }
    this.applyRequests();
    if (status === OcgProcessResult.WAITING && !retry)
      this.prompt = messages.findLast((message) => message.player < 2);
    return { status, messages, retry };
  }

  respond(response) {
    this.waiting = null;
    this.core.duelSetResponse(this.handle, response);
  }

  destroy() {
    this.core.destroyDuel(this.handle);
  }
}
