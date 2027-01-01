// Draft Onslaught on the duel engine (prototype): one duel for three players. The engine needs the three-player patch
// (tools/onslaught_engine). Its two sides are the current fight and the third player waits on its bench; this module
// keeps the turn rules (onslaught-turns.js) and the engine in step. It only reads messages and passes answers on: the
// caller decides every choice.
import {
  OcgDuelMode,
  OcgLocation,
  OcgMessageType as M,
  OcgPosition,
  OcgProcessResult,
  OcgResponseType as R,
  SelectBattleCMDAction,
  SelectIdleCMDAction,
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

// The engine's player value for the bench, and for "no player" (and a drawn duel).
export const BENCH = 4;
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

export class OnslaughtDuel {
  // `decks` = [{ main, extra }] for seats 0, 1 and 2, already shuffled; `scripts` and `cardData` as engine.js has
  // them; `setup(duel)` runs before the duel starts, to place cards.
  constructor({ core, cardData, scripts, decks, seed, setup, ...options }) {
    this.core = core;
    this.scripts = scripts;
    this.cardData = cardData;
    this.game = createGame(options);
    const startingLP = options.startingLP ?? DEFAULT_LP;
    // The seat on each engine side, and the seat on the bench.
    this.sides = [0, 1];
    this.bench = 2;
    this.lifePoints = [startingLP, startingLP, startingLP];
    // Every player's LP as each turn began, for the duel log: [0] is turn 1.
    this.lifePointHistory = [];
    this.errors = [];
    // What card scripts asked the driver for since the last look (onslaught-reversal.js).
    this.requests = [];
    this.messages = [];
    this.turnOver = false;
    this.planned = null;
    this.pendingReward = null;
    // A player left while sitting out: their cards go when the next turn starts.
    this.benchLeft = false;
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
    this.seatTurn(1, this.sides, this.sides[0], this.bench);
    decks.forEach(({ main, extra = [] }, seat) => {
      const side = seat === this.bench ? BENCH : seat;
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
  // off on the bench, so a script loads once, while its seat is on a side.
  loadRelics([first, second, benched]) {
    for (const script of [first, second]) if (script) this.lua(script);
    if (!benched) return;
    this.lua("Debug.SwapBench(1)");
    this.lua(benched);
    this.lua("Debug.SwapBench(1)");
  }

  // Records for the scripts which seat is on each side in turn `turn`, and which one takes it.
  seatTurn(turn, sides, actor, bench) {
    this.lua(
      `${SEATS_GLOBAL}[${turn}]={${sides.join(",")},actor=${actor},[${BENCH + 1}]=${bench}}`,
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

  // The engine side `seat` is on, BENCH while sitting out.
  sideOf(seat) {
    const side = this.sides.indexOf(seat);
    return side < 0 ? BENCH : side;
  }

  seatOn(side) {
    return side === BENCH ? this.bench : this.sides[side];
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
    for (const { kind, value } of this.requests.splice(0)) {
      if (kind === "sitter-lp") this.changeLifePoints(BENCH, value);
      else if (this.canReverse()) this.reverse();
    }
  }

  // Tells the engine what to do when the next turn starts: who goes to the bench, who takes the turn.
  plan() {
    if (this.game.result) return;
    this.lua(`${COUNTDOWN_GLOBAL}=${countdownTarget(this.game)}`);
    this.lua(reversalState(this.game));
    const next = nextFight(this.game);
    const leaving = this.sides.find((seat) => !next.includes(seat));
    const sides = this.sides.map((seat) =>
      seat === leaving ? this.bench : seat,
    );
    const leavingSide = leaving === undefined ? NO_SIDE : this.sideOf(leaving);
    const eliminated =
      this.benchLeft || (leaving !== undefined && !this.game.alive[leaving]);
    const rewardSide =
      this.pendingReward === null ? NO_SIDE : sides.indexOf(this.pendingReward);
    this.planned = { sides, bench: leaving ?? this.bench };
    this.seatTurn(this.game.turn + 1, sides, next[0], this.planned.bench);
    this.lua(
      `Debug.Rotate(${leavingSide},${sides.indexOf(next[0])},${rewardSide},${eliminated})`,
    );
  }

  // A turn started: the engine has made the planned change.
  startTurn() {
    if (this.started) {
      this.sides = this.planned.sides;
      this.bench = this.planned.bench;
      this.game = endTurn(this.game, this.lifePoints);
      this.benchLeft = false;
    }
    this.started = true;
    // What the screen needs as this turn begins, before anything in it changes.
    this.turnStartLifePoints = [...this.lifePoints];
    this.lifePointHistory.push(this.turnStartLifePoints);
    this.turnOver = false;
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
    this.turnOver = true;
    this.plan();
  }

  // Takes `seat` out in the middle of the duel (out of turn time, surrender, or gone). Call it at the same step on
  // every client, while the engine waits for an answer. A player on the board ends the turn; their remaining prompts
  // are answered for them, and their cards leave when the next turn starts.
  leave(seat) {
    if (this.game.result || !this.game.alive[seat]) return;
    const onBoard = isOnBoard(this.game, seat);
    const reward = eliminationReward(this.game, seat);
    this.game = eliminate(this.game, [seat]);
    if (this.game.result) return;
    if (onBoard) {
      this.pendingReward = reward;
      this.turnOver = true;
    } else this.benchLeft = true;
    this.plan();
  }

  // The answer the duel gives by itself to the question it waits on, or null to ask its player.
  ownAnswer() {
    const { prompt, retry } = this.waiting;
    if (!retry) this.refusals = 0;
    const ending = this.turnOver && !retry && endTurnAnswer(prompt);
    if (ending) return ending;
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

// After an elimination the turn is over: leave the Main or Battle Phase as soon as the engine asks what to do.
function endTurnAnswer(prompt) {
  if (prompt.type === M.SELECT_IDLECMD && prompt.to_ep)
    return {
      type: R.SELECT_IDLECMD,
      action: SelectIdleCMDAction.TO_EP,
      index: null,
    };
  if (prompt.type === M.SELECT_BATTLECMD && prompt.to_ep)
    return {
      type: R.SELECT_BATTLECMD,
      action: SelectBattleCMDAction.TO_EP,
      index: null,
    };
  return null;
}
