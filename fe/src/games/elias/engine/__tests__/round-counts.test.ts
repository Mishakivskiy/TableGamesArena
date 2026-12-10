import { describe, expect, it } from "vitest";
import { applyAndSyncCounter } from "../reducer";
import {
  buildRoundPlan,
  defaultRoundCounts,
  defaultSettings,
  enabledRoundsFromCounts,
  normalizeRoundCounts,
} from "../rules";
import { startWith, testPacks } from "./helpers";

describe("roundCounts", () => {
  it("defaults to 2 for each non-Turkish round", () => {
    const counts = defaultRoundCounts();
    expect(counts.HARD).toBe(2);
    expect(counts.TURKISH).toBe(0);
    expect(enabledRoundsFromCounts(counts)).not.toContain("TURKISH");
  });

  it("expands consecutive repeats in ROUNDS order", () => {
    const plan = buildRoundPlan({
      enabledRounds: ["HARD", "TABOO"],
      drawingEnabled: false,
      roundCounts: { HARD: 2, TABOO: 1 },
    });
    expect(plan.map((r) => r.kind)).toEqual(["HARD", "HARD", "TABOO"]);
  });

  it("legacy enabledRounds without counts becomes count 1", () => {
    const counts = normalizeRoundCounts(undefined, ["HARD", "ENGLISH"]);
    expect(counts.HARD).toBe(1);
    expect(counts.ENGLISH).toBe(1);
    expect(counts.TABOO).toBe(0);
  });

  it("startWith honors roundCounts over single-pass plan", () => {
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
      roundCounts: { PEOPLE: 2, ENGLISH: 1 },
    });
    expect(game.rounds.map((r) => r.kind)).toEqual([
      "PEOPLE",
      "PEOPLE",
      "ENGLISH",
    ]);
    expect(game.settings.roundCounts.PEOPLE).toBe(2);
    expect(game.settings.enabledRounds).toEqual(["PEOPLE", "ENGLISH"]);
  });

  it("configure can set roundCounts in lobby", () => {
    const packs = testPacks();
    const started = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "counts-cfg",
    );
    const configured = applyAndSyncCounter(
      {
        ...started.game,
        phase: "LOBBY",
        rounds: [],
        roundIndex: 0,
      },
      {
        type: "configure",
        settings: {
          roundCounts: { HARD: 3, DRAWING: 0 },
        },
      },
      started.deps,
    ).game;
    expect(configured.settings.roundCounts.HARD).toBe(3);
    expect(configured.settings.enabledRounds).toEqual(["HARD"]);
    expect(configured.rounds.map((r) => r.kind)).toEqual([
      "HARD",
      "HARD",
      "HARD",
    ]);
  });

  it("defaultSettings includes roundCounts", () => {
    const s = defaultSettings();
    expect(s.roundCounts).toEqual(defaultRoundCounts());
  });

  it("allows a single kind with count 1 in the plan", () => {
    const plan = buildRoundPlan({
      roundCounts: { DRAWING: 1 },
      enabledRounds: ["DRAWING"],
      drawingEnabled: true,
    });
    expect(plan.map((r) => r.kind)).toEqual(["DRAWING"]);
  });

  it("backToLobby from first intro keeps settings", () => {
    const packs = testPacks();
    const { game, deps } = startWith(
      {
        format: "1v1",
        players: [["A"], ["B"]],
        roundCounts: { DRAWING: 1 },
      },
      packs,
      "back-lobby",
    );
    expect(game.phase).toBe("ROUND_INTRO");
    expect(game.settings.roundCounts.DRAWING).toBe(1);

    const backed = applyAndSyncCounter(
      game,
      { type: "backToLobby" },
      deps,
    ).game;
    expect(backed.phase).toBe("LOBBY");
    expect(backed.settings.roundCounts.DRAWING).toBe(1);
    expect(backed.settings.players).toEqual([["A"], ["B"]]);
    expect(backed.rounds.map((r) => r.kind)).toEqual(["DRAWING"]);
  });
});
