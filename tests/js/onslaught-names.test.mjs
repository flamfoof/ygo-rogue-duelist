// Players of a three-player room who look alike get their number after their name, on every screen.
import { describe, expect, it } from "vitest";
import { seatName } from "../../android/web/src/onslaught/onslaught-lobby.js";

const YUGI = 0;
const KAIBA = 1;
const MAI = 3;
const names = (...players) => {
  const room = {
    players: players.map(
      (player) => player && { name: player[0], character: player[1] },
    ),
  };
  return players.map((_, seat) => seatName(room, seat));
};

describe("names in a three-player room", () => {
  it("number two players with the same nickname, whatever their characters", () => {
    expect(names(["Kuriboh", YUGI], ["kuriboh", KAIBA], ["Mai", MAI])).toEqual([
      "Kuriboh (P1)",
      "kuriboh (P2)",
      "Mai",
    ]);
  });

  it("number two players with the same character", () => {
    expect(names(["Yugi", YUGI], ["Mai", MAI], ["Ana", YUGI])).toEqual([
      "Yugi (P1)",
      "Mai",
      "Ana (P3)",
    ]);
  });

  it("leave other players and empty seats alone", () => {
    expect(names(["Ana", YUGI], ["Ben", KAIBA], null)).toEqual([
      "Ana",
      "Ben",
      "",
    ]);
    expect(names(["Ana", YUGI], null, null)).toEqual(["Ana", "", ""]);
  });
});
