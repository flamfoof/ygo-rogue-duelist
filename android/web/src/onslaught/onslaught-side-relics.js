// The duel screen's two relic rows belong to the players on the board, who change with the turns (user, 2027-01-02).
// `run` is the screen's run, `table` the board's OnslaughtView.table().
export function showSideRelics(run, { sides, near }, room) {
  const relicsOn = (side) => [
    ...(room.relics?.[room.onslaught.order[sides[side]]] || []),
  ];
  run.artifacts = relicsOn(near);
  run.opponent_relics = relicsOn(1 - near);
  run.relic_seat = sides[near];
}
