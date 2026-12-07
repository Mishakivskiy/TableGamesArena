import { describe, expect, it } from "vitest";
import { drawCard, reconcileGameWithPacks } from "../deck";
import { createSeededRandom } from "../random";
import type { Game } from "../types";
import { makePack, word } from "./helpers";

function baseGame(overrides: Partial<Game> = {}): Game {
  return {
    schemaVersion: 1,
    id: "g",
    seed: "s",
    rngCounter: 0,
    settings: {
      format: "1v1",
      teamNames: ["A", "B"],
      players: [["A"], ["B"]],
      enabledRounds: ["HARD"],
      drawingEnabled: false,
      difficultyShift: 0,
      oneVsOneScoring: "EXPLAINER",
      excludeFlags: [],
      sound: true,
      vibration: true,
      language: "uk",
    },
    rounds: [
      {
        kind: "HARD",
        number: 1,
        packId: "elias-r1-hard",
        lang: "uk",
        mode: "TIMED_TURN",
        turnSeconds: 60,
        points: { guessed: 1, skipped: -1 },
        canSkip: true,
        hasCountdown: true,
      },
    ],
    roundIndex: 0,
    startTeam: 0,
    turnIndex: 0,
    turnOrder: [],
    phase: "TURN_ACTIVE",
    teams: [
      {
        index: 0,
        name: "A",
        score: 0,
        playerIds: ["p0"],
        explainerCursor: 0,
      },
      {
        index: 1,
        name: "B",
        score: 0,
        playerIds: ["p1"],
        explainerCursor: 0,
      },
    ],
    players: [
      { id: "p0", name: "A", teamIndex: 0, seat: 0, turnsPlayed: 0 },
      { id: "p1", name: "B", teamIndex: 1, seat: 0, turnsPlayed: 0 },
    ],
    turn: {
      id: "turn-0",
      playerId: "p0",
      teamIndex: 0,
      roundNumber: 1,
      wordIndex: 0,
      results: [],
      card: { entryId: "gone", revealed: true },
      endsAt: 1000,
    },
    decks: {
      "elias-r1-hard": {
        packId: "elias-r1-hard",
        order: ["gone", "keep-a", "missing", "keep-b"],
        next: 2,
      },
    },
    usedIds: ["gone"],
    scoreLog: [],
    packVersions: { "elias-r1-hard": "1.0.0" },
    startedAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe("reconcileGameWithPacks", () => {
  it("drops missing deck ids, refreshes version, clears dead card", () => {
    const pack = makePack("elias-r1-hard", 1, [
      word("keep-a", "a"),
      word("keep-b", "b"),
    ]);
    pack.version = "1.1.0";

    const game = reconcileGameWithPacks(baseGame(), {
      "elias-r1-hard": pack,
    });

    expect(game.packVersions["elias-r1-hard"]).toBe("1.1.0");
    expect(game.decks["elias-r1-hard"]?.order).toEqual(["keep-a", "keep-b"]);
    // next was 2 → one kept id before that index ("keep-a")
    expect(game.decks["elias-r1-hard"]?.next).toBe(1);
    expect(game.turn?.card).toBeNull();
    expect(game.phase).toBe("HAND_OFF");
  });

  it("drops empty decks so ensureDeck can rebuild", () => {
    const pack = makePack("elias-r1-hard", 1, [word("only-new", "x")]);
    const game = reconcileGameWithPacks(
      baseGame({
        decks: {
          "elias-r1-hard": {
            packId: "elias-r1-hard",
            order: ["gone", "missing"],
            next: 0,
          },
        },
        turn: null,
        phase: "ROUND_INTRO",
      }),
      { "elias-r1-hard": pack },
    );
    expect(game.decks["elias-r1-hard"]).toBeUndefined();
  });
});

describe("drawCard skips missing pack ids", () => {
  it("skips stale order entries and draws the next real word", () => {
    const pack = makePack("elias-r1-hard", 1, [
      word("keep-a", "a"),
      word("keep-b", "b"),
    ]);
    const game = baseGame({
      phase: "TURN_ACTIVE",
      turn: {
        id: "turn-0",
        playerId: "p0",
        teamIndex: 0,
        roundNumber: 1,
        wordIndex: 0,
        results: [],
        card: null,
      },
      decks: {
        "elias-r1-hard": {
          packId: "elias-r1-hard",
          order: ["ghost", "keep-a", "keep-b"],
          next: 0,
        },
      },
      usedIds: [],
    });

    const drawn = drawCard(game, "elias-r1-hard", {
      now: 1,
      packs: { "elias-r1-hard": pack },
      random: createSeededRandom("draw-skip", 0),
    });
    expect(drawn.entryId).toBe("keep-a");
  });
});
