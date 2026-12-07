import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { applyAndSyncCounter } from "../reducer";
import { deps, run, startWith, testPacks, toTimedActive } from "./helpers";

describe("scoring per round", () => {
  it("R1: guessed +1, skipped -1", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith({ format: "1v1", players: [["A"], ["B"]] }, packs);
    game = toTimedActive(game, d);
    expect(game.phase).toBe("TURN_ACTIVE");
    expect(game.turn?.card).toBeTruthy();

    game = run(game, { type: "guessed", now: 1_000_100 }, d);
    expect(game.teams[game.turn!.teamIndex].score).toBe(1);

    game = run(game, { type: "skip", now: 1_000_200 }, d);
    expect(game.teams[game.turn!.teamIndex].score).toBe(0);
  });

  it("R2 taboo forbidden burns for -1", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: false },
      packs,
      "taboo",
    );
    // Skip to round 2: finish round 1 quickly by confirming empty reviews… instead jump state
    game = {
      ...game,
      roundIndex: 1,
      startTeam: 0,
    };
    const prepared = applyAndSyncCounter(
      game,
      { type: "continue" },
      d,
    );
    // We're still on ROUND_INTRO of r1. Rebuild: start and manually set round
    ({ game, deps: d } = startWith(
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "taboo2",
    ));
    // Force round 2
    game = {
      ...game,
      roundIndex: 1,
      turnOrder: game.turnOrder,
    };
    d = {
      ...d,
      random: createSeededRandom("taboo2", game.rngCounter),
      packs,
    };
    // ensure deck for taboo by going through prepare via continue from a fake ROUND_SUMMARY
    game = {
      ...game,
      phase: "ROUND_SUMMARY",
      roundIndex: 0,
    };
    game = run(game, { type: "continue" }, d);
    expect(game.phase).toBe("ROUND_INTRO");
    expect(game.rounds[game.roundIndex]?.kind).toBe("TABOO");

    game = toTimedActive(game, d, 2_000_000);
    const team = game.turn!.teamIndex;
    game = run(game, { type: "forbidden", now: 2_000_100 }, d);
    expect(game.teams[team].score).toBe(-1);
    expect(game.turn?.results.at(-1)?.outcome).toBe("FORBIDDEN");
  });

  it("R6 english +2 / -2", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      { format: "1v1", players: [["A"], ["B"]], drawingEnabled: false },
      packs,
    );
    // walk summaries until ENGLISH
    while (game.rounds[game.roundIndex]?.kind !== "ENGLISH") {
      game = { ...game, phase: "ROUND_SUMMARY" };
      game = run(game, { type: "continue" }, {
        ...d,
        random: createSeededRandom(game.seed, game.rngCounter),
      });
      d = { ...d, random: createSeededRandom(game.seed, game.rngCounter) };
    }
    game = toTimedActive(game, d, 3_000_000);
    const team = game.turn!.teamIndex;
    game = run(game, { type: "guessed", now: 3_000_100 }, d);
    expect(game.teams[team].score).toBe(2);
    game = run(game, { type: "skip", now: 3_000_200 }, d);
    expect(game.teams[team].score).toBe(0);
  });

  it("timer end does not score current card", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith({ format: "1v1", players: [["A"], ["B"]] }, packs);
    game = toTimedActive(game, d, 5_000_000);
    const cardId = game.turn!.card!.entryId;
    const beforeUsed = game.usedIds.includes(cardId);
    expect(beforeUsed).toBe(true);
    const endsAt = game.turn!.endsAt!;
    game = run(game, { type: "tick", now: endsAt }, d);
    expect(game.phase).toBe("TURN_REVIEW");
    expect(game.usedIds.includes(cardId)).toBe(false);
    expect(game.teams[0].score + game.teams[1].score).toBe(0);
  });
});

describe("drawing optional", () => {
  it("skips DRAWING when disabled", () => {
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
      drawingEnabled: false,
    });
    expect(game.rounds.map((r) => r.kind)).toEqual([
      "HARD",
      "TABOO",
      "PEOPLE",
      "TWENTY_TWO",
      "ENGLISH",
    ]);
  });

  it("includes DRAWING when enabled", () => {
    const { game } = startWith({
      format: "1v1",
      players: [["A"], ["B"]],
      drawingEnabled: true,
    });
    expect(game.rounds.some((r) => r.kind === "DRAWING")).toBe(true);
  });
});
