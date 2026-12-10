import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { applyAndSyncCounter } from "../reducer";
import { totals } from "../scoring";
import { deps, run, startWith, testPacks, toTimedActive } from "./helpers";

describe("no duplicate words within a game", () => {
  it("usedIds grows and never repeats on subsequent draws", () => {
    const packs = testPacks(80);
    let { game, deps: d } = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "dedupe",
    );
    game = toTimedActive(game, d, 1_000_000);
    const seen = new Set<string>();
    for (let i = 0; i < 15; i += 1) {
      const id = game.turn?.card?.entryId;
      expect(id).toBeTruthy();
      expect(seen.has(id!)).toBe(false);
      seen.add(id!);
      game = run(game, { type: "guessed", now: 1_000_000 + i * 10 }, {
        ...d,
        random: createSeededRandom(game.seed, game.rngCounter),
      });
      d = { ...d, random: createSeededRandom(game.seed, game.rngCounter) };
    }
    expect(new Set(game.usedIds).size).toBe(game.usedIds.length);
    for (const id of seen) {
      expect(game.usedIds).toContain(id);
    }
  });
});

describe("tie after last round", () => {
  it("goes to RESULT as a draw (no sudden death)", () => {
    const packs = testPacks();
    const started = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: false },
      packs,
      "tie",
    );
    let game = started.game;
    const d = started.deps;
    game = {
      ...game,
      roundIndex: game.rounds.length - 1,
      phase: "ROUND_SUMMARY",
      scoreLog: [],
      teams: [
        { ...game.teams[0], score: 0 },
        { ...game.teams[1], score: 0 },
      ],
    };
    expect(totals(game)).toEqual([0, 0]);

    const result = applyAndSyncCounter(game, { type: "continue" }, {
      ...d,
      random: createSeededRandom(game.seed, game.rngCounter),
      packs,
    });
    game = result.game;
    expect(game.sudden).toBeUndefined();
    expect(game.phase).toBe("RESULT");
    expect(totals(game)).toEqual([0, 0]);
  });
});

describe("resume from saved state", () => {
  it("JSON round-trip preserves and continues play", () => {
    const packs = testPacks();
    const started = startWith(
      { format: "2v2", players: [["A1", "A2"], ["B1", "B2"]] },
      packs,
      "resume",
    );
    let game = started.game;
    const d = started.deps;
    game = toTimedActive(game, d, 7_000_000);
    game = run(game, { type: "guessed", now: 7_000_100 }, d);

    const raw = JSON.stringify(game);
    const restored = JSON.parse(raw) as typeof game;
    expect(restored.schemaVersion).toBe(1);
    expect(restored.usedIds).toEqual(game.usedIds);
    expect(restored.phase).toBe(game.phase);

    const d2 = deps(packs, game.seed, 7_000_200, restored.rngCounter);
    const continued = run(restored, { type: "skip", now: 7_000_200 }, d2);
    expect(continued.turn?.results.length).toBe(game.turn!.results.length + 1);
  });

  it("pause stores remaining; resume re-arms endsAt", () => {
    const packs = testPacks();
    const started = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "pause",
    );
    let game = started.game;
    const d = started.deps;
    const t0 = 8_000_000;
    game = toTimedActive(game, d, t0);
    const endsAt = game.turn!.endsAt!;
    game = run(game, { type: "pause", now: t0 + 10_000 }, d);
    expect(game.turn?.endsAt).toBeUndefined();
    expect(game.turn?.pausedRemainingMs).toBe(endsAt - (t0 + 10_000));

    const resumeAt = t0 + 60_000;
    game = run(game, { type: "resume", now: resumeAt }, d);
    expect(game.turn?.endsAt).toBe(resumeAt + (endsAt - (t0 + 10_000)));
  });
});
