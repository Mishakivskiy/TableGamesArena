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
    // Auto-advances to the next WORD_HIDDEN (no WORD_DONE / next tap).
    expect(game.phase).toBe("WORD_HIDDEN");
    expect(game.turn?.wordIndex).toBe(1);
    expect(game.teams[team].score).toBe(1);

    game = run(game, { type: "reveal", now: t0 + 2000 }, deps);
    game = run(game, { type: "tick", now: t0 + 2000 + 22_000 }, deps);
    expect(game.phase).toBe("WORD_HIDDEN");
    expect(game.turn?.wordIndex).toBe(2);
    expect(game.turn?.results.at(-1)?.outcome).toBe("NOT_GUESSED");

    game = run(game, { type: "reveal", now: t0 + 3000 }, deps);
    game = run(game, { type: "guessed", now: t0 + 3100 }, deps);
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

describe("drawing round — shared 111s clock", () => {
  it("one turn timer; guessed → WORD_HIDDEN → reveal (like R5)", () => {
    const packs = testPacks();
    let { game, deps } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: true },
      packs,
      "draw",
    );
    ({ game, deps } = advanceToKind(game, deps, "DRAWING"));
    expect(game.rounds[game.roundIndex]?.turnSeconds).toBe(111);
    expect(game.rounds[game.roundIndex]?.wordsPerTurn).toBe(0);

    const t0 = 20_000_000;
    game = run(game, { type: "continue" }, deps);
    game = run(game, { type: "handOffAck" }, deps);
    game = run(game, { type: "ready", now: t0 }, deps);
    expect(game.phase).toBe("COUNTDOWN");

    game = run(game, { type: "tick", now: t0 + 3000 }, deps);
    expect(game.phase).toBe("WORD_HIDDEN");
    const endsAt = game.turn!.endsAt!;
    expect(endsAt).toBe(t0 + 3000 + 111_000);

    const revealed = applyAndSyncCounter(
      game,
      { type: "reveal", now: t0 + 4000 },
      deps,
    );
    expect(revealed.effects.some((e) => e.kind === "clearCanvas")).toBe(true);
    game = revealed.game;
    expect(game.phase).toBe("WORD_ACTIVE");
    expect(game.turn?.endsAt).toBe(endsAt);

    const team = game.turn!.teamIndex;
    const afterGuess = applyAndSyncCounter(
      game,
      { type: "guessed", now: t0 + 5000 },
      deps,
    );
    expect(afterGuess.effects.some((e) => e.kind === "clearCanvas")).toBe(true);
    game = afterGuess.game;
    expect(game.phase).toBe("WORD_HIDDEN");
    expect(game.turn?.wordIndex).toBe(1);
    expect(game.turn?.endsAt).toBe(endsAt);
    expect(game.turn?.card).toBeNull();
    expect(game.teams[team].score).toBe(2);

    game = run(game, { type: "reveal", now: t0 + 6000 }, deps);
    expect(game.phase).toBe("WORD_ACTIVE");
    expect(game.turn?.card).toBeTruthy();
    expect(game.turn?.endsAt).toBe(endsAt);

    game = run(game, { type: "guessed", now: t0 + 7000 }, deps);
    expect(game.phase).toBe("WORD_HIDDEN");
    expect(game.turn?.wordIndex).toBe(2);
    expect(game.teams[team].score).toBe(4);
    expect(game.turn?.results).toHaveLength(2);
  });

  it("buzzer keeps last drawing word unlimited", () => {
    const packs = testPacks();
    let { game, deps } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: true },
      packs,
      "draw-last",
    );
    ({ game, deps } = advanceToKind(game, deps, "DRAWING"));
    const t0 = 30_000_000;
    game = run(game, { type: "continue" }, deps);
    game = run(game, { type: "handOffAck" }, deps);
    game = run(game, { type: "ready", now: t0 }, deps);
    game = run(game, { type: "tick", now: t0 + 3000 }, deps);
    const endsAt = game.turn!.endsAt!;
    game = run(game, { type: "reveal", now: t0 + 4000 }, deps);
    const cardId = game.turn!.card!.entryId;

    game = run(game, { type: "tick", now: endsAt }, deps);
    expect(game.phase).toBe("WORD_ACTIVE");
    expect(game.turn?.lastWord).toBe(true);
    expect(game.turn?.card?.entryId).toBe(cardId);

    game = run(game, { type: "guessed", now: endsAt + 20_000 }, deps);
    expect(game.phase).toBe("TURN_REVIEW");
    expect(game.usedIds.includes(cardId)).toBe(true);
  });
});
