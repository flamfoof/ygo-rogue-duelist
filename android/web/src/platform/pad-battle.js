// Where the controller's selection starts in your Battle Phase (mobile.js padControl.snap; TacoDom on itch.io, 2026-12-29).
let startedFor = null; // the engine and turn whose Battle Phase already had its start

/** Your leftmost monster that can attack, once per Battle Phase; null at any other time. */
export function battlePhaseStart(app, engine, M) {
  const pending = engine?.pending;
  if (pending?.player !== 0 || pending.type !== M.SELECT_BATTLECMD) return null;
  const phase = `${engine.presentationDuel}:${engine.turn}`;
  if (startedFor?.engine === engine && startedFor.phase === phase) return null;
  startedFor = { engine, phase };
  const [first] = (pending.attacks || [])
    .map((attacker) => attacker.sequence)
    .sort((a, b) => a - b);
  return first === undefined
    ? null
    : app.querySelector(`.mat [data-zone="0,4,${first}"]`);
}
