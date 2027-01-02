// TagCrew: what a three- or four-player Tag room adds to TagSession (tag-session.js), which creates one for such rooms only. The
// host's crew knows which guests are here, starts the run once everyone is, passes one guest's messages on to the others
// and lets the CPU play for a missing player. A guest's crew only keeps the state the host sends ("crew" messages).
import { playUISound } from "../audio/ui-sounds.js";
import { partnerSleeve } from "../cosmetics/sleeves.js";

// ms. absent: how long a player may be gone between duels before the CPU takes their seat. vote: how long a duel waits
// for a player before the others may let the CPU play.
export const CREW_WAITS = { absent: 20000, vote: 300000 };
const PLAYER_JOINED_SOUND = "reward-ding";

export class TagCrew {
  constructor(session) {
    this.session = session;
    this.hellos = new Map(); // guest seat -> their last hello (host only)
    this.online = new Set(); // guests linked and checked (host only)
    this.timers = new Map();
    this.shared = {
      characters: [],
      sleeves: [],
      online: [],
      cpu: [], // seats the CPU plays
      asking: [], // missing players the others may hand to the CPU
      votes: {}, // missing seat -> seats that agreed
    };
  }
  get guests() {
    return this.session.peer.guestSeats;
  }
  get hosting() {
    return this.session.seat === 0;
  }
  get inDuel() {
    return this.session.view?.phase === "duel";
  }
  get inLobby() {
    return !this.session.view || this.session.view.phase === "lobby";
  }
  playsForCpu(seat) {
    return this.shared.cpu.includes(seat);
  }
  sleeveOf(seat) {
    return this.shared.sleeves[seat] ?? null;
  }
  everyoneHere() {
    return this.guests.every((seat) => this.online.has(seat));
  }
  // The run goes on while every guest is here or replaced by the CPU, and at least one of them is here.
  ready() {
    return (
      this.online.size > 0 &&
      this.guests.every(
        (seat) => this.online.has(seat) || this.playsForCpu(seat),
      )
    );
  }

  // Host: a guest's link opened or closed.
  link(state, seat) {
    const { session } = this;
    if (state === "connected")
      session.enqueue(async () => session.send(await session.greeting(), seat));
    else if (state === "disconnected") this.gone(seat, CREW_WAITS);
  }
  // Host: a guest is away. `waits` is shorter for one who left on purpose.
  gone(seat, waits) {
    if (!this.online.delete(seat) && !this.timers.has(seat)) return;
    clearTimeout(this.timers.get(seat));
    const wait = this.inDuel ? waits.vote : waits.absent;
    this.timers.set(
      seat,
      setTimeout(() => {
        this.timers.delete(seat);
        this.session.enqueue(() => this.missing(seat));
      }, wait),
    );
    this.session.enqueue(() => this.update());
  }
  // Host: the wait is over. Between duels the CPU takes the seat; during a duel the others are asked.
  async missing(seat) {
    if (this.online.has(seat) || this.inLobby) return;
    if (this.inDuel) this.shared.asking = [...this.shared.asking, seat];
    else this.shared.cpu = [...this.shared.cpu, seat];
    await this.update();
  }
  // One player agrees that the CPU plays for `seat`. Guests ask the host.
  vote(seat, voter = this.session.seat) {
    if (!this.hosting) {
      this.session.tell({ kind: "cpu-vote", seat });
      return;
    }
    if (!this.shared.asking.includes(seat)) return;
    const votes = new Set([...(this.shared.votes[seat] || []), voter]);
    this.shared.votes = { ...this.shared.votes, [seat]: [...votes] };
    if ([0, ...this.online].every((present) => votes.has(present))) {
      this.stopAsking(seat);
      this.shared.cpu = [...this.shared.cpu, seat];
    }
    this.session.enqueue(() => this.update());
  }
  stopAsking(seat) {
    this.shared.asking = this.shared.asking.filter((other) => other !== seat);
    this.shared.votes = { ...this.shared.votes, [seat]: [] };
  }

  // Host: a guest's hello. The run starts, or is restored, when the players it needs are here.
  async hello(message, seat) {
    const { session } = this;
    await session.checkHello(message);
    if (message.answer && this.online.has(seat)) return;
    if (!message.answer) {
      session.tell(await session.greeting(true), seat);
      session.sendChatHistory(seat);
    }
    if (!this.online.has(seat) && this.inLobby)
      playUISound(PLAYER_JOINED_SOUND);
    clearTimeout(this.timers.get(seat));
    this.timers.delete(seat);
    this.hellos.set(seat, message);
    this.online.add(seat);
    this.stopAsking(seat);
    if (!this.inDuel) this.giveBack(seat);
    await this.openRun();
    await this.update();
    if (!session.active) return;
    await session.broadcast();
    session.catchUp(message.duel, seat);
    session.onStatus("connected", session.code);
  }
  giveBack(seat) {
    this.shared.cpu = this.shared.cpu.filter((other) => other !== seat);
  }
  // Host: creates the lobby's run from everyone's hello, or restores a saved one.
  async openRun() {
    const { session } = this;
    if (session.active) {
      if (this.inLobby && !session.resumeSlot && this.everyoneHere())
        await this.createRun();
      return;
    }
    if (session.peer.started)
      await session.backend("tag-restore", { code: session.code });
    else if (!this.everyoneHere()) return;
    else if (session.resumeSlot)
      await session.backend("tag-resume", {
        code: session.code,
        slot: session.resumeSlot,
        profiles: this.everyones("profile"),
      });
    else await this.createRun();
    session.active = true;
  }
  createRun() {
    return this.session.createRun({
      characters: this.everyones("character"),
      variants: this.everyones("variant").map((variant) => variant || 0),
      profiles: this.everyones("profile"),
    });
  }
  // One hello field of each player, by seat; undefined for a guest who has not come yet.
  everyones(field) {
    return [
      this.session,
      ...this.guests.map((seat) => this.hellos.get(seat)),
    ].map((player) => player?.[field]);
  }
  // Host: the room is closed to new players once the run leaves the lobby.
  async markStarted() {
    const { peer } = this.session;
    if (peer.started || this.inLobby) return;
    await peer.request("started");
    peer.started = true;
  }

  // Host: who is here changed. Pauses or resumes the run, tells the campaign who the CPU plays and tells everyone.
  async update() {
    const { session } = this;
    if (!this.hosting) return;
    if (!this.inDuel)
      for (const seat of this.online) {
        this.stopAsking(seat);
        this.giveBack(seat);
      }
    const was = session.connected,
      before = JSON.stringify(session.view?.cpu || []);
    session.connected = this.ready();
    const { sleeve, content } = session;
    this.shared = {
      ...this.shared,
      online: [0, ...this.online],
      characters:
        session.view?.characters ||
        this.everyones("character").map((id) => id ?? null),
      sleeves: [
        sleeve,
        ...this.guests.map((seat) =>
          partnerSleeve(content, this.hellos.get(seat)),
        ),
      ],
    };
    session.tell({ kind: "crew", shared: this.shared });
    if (session.active) {
      if (JSON.stringify(this.shared.cpu) !== before)
        await session.backend("tag-cpu", this.shared.cpu);
      await session.backend("tag-pause", !session.connected);
      if (was !== session.connected || !this.inLobby) await session.broadcast();
      session.schedule();
    }
    session.onStatus(session.connected ? "connected" : "disconnected");
  }
  // A guest takes the news from the host.
  receive({ shared }) {
    if (this.hosting || !shared) return;
    this.shared = { ...this.shared, ...shared };
    this.session.onStatus("crew");
    if (this.session.engine) this.session.present();
  }

  // Host: passes one guest's message on to the other guests.
  relay(message, from) {
    if (!this.hosting) return;
    for (const seat of this.online)
      if (seat !== from) this.session.tell(message, seat);
  }
  // Host, after each duel step: a player who came back takes over from the CPU at the start of their own turn.
  turnStarted(engine) {
    const seat = engine.activeSeats[0];
    if (
      !this.hosting ||
      engine.player !== 0 ||
      !this.playsForCpu(seat) ||
      !this.online.has(seat)
    )
      return;
    this.giveBack(seat);
    this.session.enqueue(() => this.update());
  }
  // The duel view of a player the CPU still plays for: they watch until their next turn.
  watching(snapshot) {
    if (!this.playsForCpu(this.session.seat)) return snapshot;
    snapshot.pending = null;
    Object.assign(snapshot.tag, { canRespond: false, waitingForPartner: true });
    return snapshot;
  }
  stop() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
