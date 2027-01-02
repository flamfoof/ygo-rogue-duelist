// Flags of 2027-01-01. Run: npx vitest run tests/js/flags_jan1.test.mjs
// "CPU not ending turn": an answer that failed left the prompt open and nobody was asked again. respond() is run here from
// its own source with stand-ins for the page around it.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("../../android/web/mobile.js", import.meta.url),
  "utf8",
).replaceAll("\r\n", "\n");
const START = "let askedAgain = null;";
const END = "\n// Every new duel starts on Chain sometimes";
const respondSource = source.slice(source.indexOf(START), source.indexOf(END));

// Everything respond() reads from the page. `engine.respond` decides what happens to the answer.
function page(engine) {
  const calls = { scheduled: 0, toasts: [] };
  const nothing = () => {};
  const names = {
    inspectionPaused: () => false,
    partnerHolds: () => false,
    autobattling: () => false,
    markAutobattled: nothing,
    promptKey: () => "",
    clearAnsweredPrompt: nothing,
    removeActions: nothing,
    refusedYujo: () => false,
    freeTurnLimit: nothing,
    ensureFusionCue: nothing,
    playDuelCues: async () => {},
    waitForInspection: async () => {},
    command: async () => {},
    encode: (value) => value,
    phaseCheckpoint: () => null,
    renderDuel: nothing,
    engineErrorText: (error) => error.message,
    toast: (text) => calls.toasts.push(text),
    scheduleAI: () => calls.scheduled++,
    pickSet: new Set(),
  };
  const respond = new Function(
    "engine",
    ...Object.keys(names),
    `let partnerAnswer=false,summonProcedure=null,manualChainTimer=0,manualChainPrompt=null,heldChainPrompt=null,
      stagedChoice=null,promptHidden=false,tributeDefaultPrompt=null,tagUI=null,screen="duel",placeSet=[],busy=false,
      lesson=null,chainOverride=false,sandbox=null,duelEnding=false,snapshot={turn:1,phase:4,player:1};
    ${respondSource}
    return respond;`,
  )(engine, ...Object.values(names));
  return { respond, calls };
}

describe("an answer that fails", () => {
  let engine;
  beforeEach(() => {
    engine = { pending: { player: 1 }, finished: null };
    engine.respond = () => {
      throw Error("refused");
    };
  });

  it("asks again, once for each prompt", async () => {
    const { respond, calls } = page(engine);
    await respond({});
    expect(calls).toEqual({
      scheduled: 1,
      toasts: ["Selection could not resolve: refused"],
    });
    await respond({});
    expect(calls.scheduled).toBe(1);
    engine.pending = { player: 1 };
    await respond({});
    expect(calls.scheduled).toBe(2);
  });

  it("asks only once after an answer that worked", async () => {
    engine.respond = () => ({ turn: 1, phase: 4, player: 1 });
    const { respond, calls } = page(engine);
    await respond({});
    expect(calls).toEqual({ scheduled: 1, toasts: [] });
  });
});
