import { describe, expect, it } from "vitest";
import { createLobbyGame, startGame } from "../index";
import {
  defaultRoundCounts,
  enabledRoundsFromCounts,
} from "../rules";
import { applyAndSyncCounter } from "../reducer";
import { createSeededRandom } from "../random";
import { deps, testPacks } from "./helpers";

describe("lobby only taboo", () => {
  it("plan is a single TABOO round after create + configure + start", () => {
    const roundCounts = defaultRoundCounts([]);
    roundCounts.TABOO = 1;
    const enabledRounds = enabledRoundsFromCounts(roundCounts);
    const settings = {
      format: "1v1" as const,
      players: [["A"], ["B"]] as [string[], string[]],
      teamNames: ["Blue", "Orange"] as [string, string],
      roundCounts,
      enabledRounds,
      drawingEnabled: false,
    };

    let lobby = createLobbyGame(settings);
    expect(lobby.rounds.map((r) => r.kind)).toEqual(["TABOO"]);

    // Mirrors useGame.startNew configure pass
    lobby = applyAndSyncCounter(
      lobby,
      { type: "configure", settings },
      { now: 1, random: createSeededRandom("lobby", 0), packs: {} },
    ).game;
    expect(lobby.rounds.map((r) => r.kind)).toEqual(["TABOO"]);
    expect(lobby.settings.roundCounts.TABOO).toBe(1);
    expect(lobby.settings.roundCounts.HARD).toBe(0);

    const packs = testPacks();
    const started = startGame(
      settings,
      deps(packs, "only-taboo"),
      "only-taboo",
    ).game;
    expect(started.rounds.map((r) => r.kind)).toEqual(["TABOO"]);
    expect(started.rounds).toHaveLength(1);
  });
});
