import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { EngineError } from "../types";
import { applyAndSyncCounter } from "../reducer";
import { run, startWith, testPacks } from "./helpers";

function advanceToKind(
  game: ReturnType<typeof startWith>["game"],
  deps: ReturnType<typeof startWith>["deps"],
  kind: string,
) {
  let g = game;
  let d = deps;
  while (g.rounds[g.roundIndex]?.kind !== kind) {
    g = { ...g, phase: "ROUND_SUMMARY" };
    g = run(g, { type: "continue" }, {
      ...d,
      random: createSeededRandom(g.seed, g.rngCounter),
    });
    d = { ...d, random: createSeededRandom(g.seed, g.rngCounter) };
  }
  return { game: g, deps: d };
}

describe("R5 twenty-two flow", () => {
  it("reveal starts 22s timer; guessed +1; three words then review", () => {
    const packs = testPacks();
    let { game, deps } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: true },
      packs,
      "r5",
    );
    ({ game, deps } = advanceToKind(game, deps, "TWENTY_TWO"));

    const t0 = 10_000_000;
    game = run(game, { type: "continue" }, deps);
    game = run(game, { type: "handOffAck" }, deps);
    game = run(game, { type: "ready", now: t0 }, deps);
    expect(game.phase).toBe("WORD_HIDDEN");

    game = run(game, { type: "reveal", now: t0 }, deps);
    expect(game.phase).toBe("WORD_ACTIVE");
    expect(game.turn?.endsAt).toBe(t0 + 22_000);
    expect(game.turn?.card?.revealed).toBe(true);

    const team = game.turn!.teamIndex;
    game = run(game, { type: "guessed", now: t0 + 1000 }, deps);
    expect(game.phase).toBe("WORD_DONE");
    expect(game.teams[team].score).toBe(1);

    game = run(game, { type: "nextWord" }, deps);
    expect(game.phase).toBe("WORD_HIDDEN");
    expect(game.turn?.wordIndex).toBe(1);

    game = run(game, { type: "reveal", now: t0 + 2000 }, deps);
    game = run(game, { type: "tick", now: t0 + 2000 + 22_000 }, deps);
    expect(game.phase).toBe("WORD_DONE");
    expect(game.turn?.results.at(-1)?.outcome).toBe("NOT_GUESSED");

    game = run(game, { type: "nextWord" }, deps);
    game = run(game, { type: "reveal", now: t0 + 3000 }, deps);
    game = run(game, { type: "guessed", now: t0 + 3100 }, deps);
    game = run(game, { type: "nextWord" }, deps);
    expect(game.phase).toBe("TURN_REVIEW");
    expect(game.turn?.results).toHaveLength(3);
    expect(game.teams[team].score).toBe(2);
  });

  it("rejects skip in R5", () => {
    const packs = testPacks();
    let { game, deps } = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "r5skip",
    );
    ({ game, deps } = advanceToKind(game, deps, "TWENTY_TWO"));
    game = run(game, { type: "continue" }, deps);
    game = run(game, { type: "handOffAck" }, deps);
    game = run(game, { type: "ready", now: 1 }, deps);
    expect(() =>
      applyAndSyncCounter(game, { type: "skip", now: 2 }, deps),
    ).toThrow(EngineError);
  });
});

describe("drawing round", () => {
  it("no skip; guessed +2; clearCanvas on reveal/next", () => {
    const packs = testPacks();
    let { game, deps } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: true },
      packs,
      "draw",
    );
    ({ game, deps } = advanceToKind(game, deps, "DRAWING"));
    const t0 = 20_000_000;
    game = run(game, { type: "continue" }, deps);
    game = run(game, { type: "handOffAck" }, deps);
    game = run(game, { type: "ready", now: t0 }, deps);

    const revealed = applyAndSyncCounter(
      game,
      { type: "reveal", now: t0 },
      deps,
    );
    expect(revealed.effects.some((e) => e.kind === "clearCanvas")).toBe(true);
    game = revealed.game;

    const team = game.turn!.teamIndex;
    game = run(game, { type: "guessed", now: t0 + 500 }, deps);
    expect(game.teams[team].score).toBe(2);

    const next = applyAndSyncCounter(game, { type: "nextWord" }, deps);
    expect(next.effects.some((e) => e.kind === "clearCanvas")).toBe(true);
    expect(next.game.phase).toBe("WORD_HIDDEN");
    expect(next.game.turn?.wordIndex).toBe(1);
  });
});
