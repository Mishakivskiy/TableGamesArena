import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { defaultSettings, normalizeEnabledRounds } from "../rules";
import { applyAndSyncCounter } from "../reducer";
import { run, startWith, testPacks, toTimedActive } from "./helpers";

describe("R7 Turkish optional round", () => {
  it("is off by default", () => {
    expect(defaultSettings().enabledRounds.includes("TURKISH")).toBe(false);
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
    });
    expect(game.rounds.map((r) => r.kind)).not.toContain("TURKISH");
    expect(game.rounds.at(-1)?.kind).toBe("ENGLISH");
  });

  it("empty enabledRounds fallback excludes TURKISH (old saves)", () => {
    expect(normalizeEnabledRounds(undefined)).not.toContain("TURKISH");
    expect(normalizeEnabledRounds([])).not.toContain("TURKISH");
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
      // Simulate pre-R7 settings that never listed TURKISH
      enabledRounds: [
        "HARD",
        "TABOO",
        "PEOPLE",
        "DRAWING",
        "TWENTY_TWO",
        "ENGLISH",
      ],
    });
    expect(game.rounds.map((r) => r.kind)).not.toContain("TURKISH");
  });

  it("comes after ENGLISH when enabled", () => {
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
      enabledRounds: ["ENGLISH", "TURKISH"],
    });
    expect(game.rounds.map((r) => r.kind)).toEqual(["ENGLISH", "TURKISH"]);
  });

  it("scores +2 / −2", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      {
        format: "1v1",
        players: [["A"], ["B"]],
        enabledRounds: ["TURKISH"],
      },
      packs,
      "r7score",
    );
    expect(game.rounds[0]?.kind).toBe("TURKISH");
    const t0 = 40_000_000;
    game = toTimedActive(game, d, t0);
    const team = game.turn!.teamIndex;

    game = run(game, { type: "guessed", now: t0 + 3100 }, d);
    expect(game.teams[team].score).toBe(2);

    game = run(
      game,
      { type: "skip", now: t0 + 3200 },
      { ...d, random: createSeededRandom(game.seed, game.rngCounter) },
    );
    expect(game.teams[team].score).toBe(0);

    // Confirm deltas via score log
    const deltas = game.scoreLog.map((e) => e.delta);
    expect(deltas).toContain(2);
    expect(deltas).toContain(-2);
  });

  it("configure can enable TURKISH mid-lobby", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "r7cfg",
    );
    // Reset to lobby-like configure path after start is awkward; use fresh lobby via startGame path
    const configured = applyAndSyncCounter(
      {
        ...game,
        phase: "LOBBY",
        rounds: [],
        roundIndex: 0,
      },
      {
        type: "configure",
        settings: {
          enabledRounds: ["HARD", "TURKISH"],
        },
      },
      d,
    ).game;
    expect(configured.rounds.map((r) => r.kind)).toEqual(["HARD", "TURKISH"]);
  });
});
