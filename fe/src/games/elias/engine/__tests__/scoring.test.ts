import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { run, startWith, testPacks, toTimedActive } from "./helpers";

describe("scoring per round", () => {
  it("R1: guessed +1, skipped -1", () => {
    const packs = testPacks();
    const started = startWith({ format: "1v1", players: [["A"], ["B"]] }, packs);
    let game = started.game;
    const d = started.deps;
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
      { format: "1v1", players: [["A"], ["B"]] },
      packs,
      "taboo2",
    );
    // Jump via ROUND_SUMMARY → next round (TABOO)
    game = {
      ...game,
      phase: "ROUND_SUMMARY",
      roundIndex: 0,
    };
    d = {
      ...d,
      random: createSeededRandom("taboo2", game.rngCounter),
      packs,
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

  it("timer end keeps last word unlimited; resolving does not return it to the deck", () => {
    const packs = testPacks();
    const started = startWith({ format: "1v1", players: [["A"], ["B"]] }, packs);
    let game = started.game;
    const d = started.deps;
    game = toTimedActive(game, d, 5_000_000);
    const cardId = game.turn!.card!.entryId;
    expect(game.usedIds.includes(cardId)).toBe(true);
    const endsAt = game.turn!.endsAt!;
    game = run(game, { type: "tick", now: endsAt }, d);
    expect(game.phase).toBe("TURN_ACTIVE");
    expect(game.turn?.lastWord).toBe(true);
    expect(game.turn?.endsAt).toBeUndefined();
    expect(game.turn?.card?.entryId).toBe(cardId);
    expect(game.usedIds.includes(cardId)).toBe(true);

    const team = game.turn!.teamIndex;
    game = run(game, { type: "guessed", now: endsAt + 30_000 }, d);
    expect(game.phase).toBe("TURN_REVIEW");
    expect(game.teams[team].score).toBe(1);
    expect(game.usedIds.includes(cardId)).toBe(true);
    // Not sitting at the front of the deck for the next explainer
    const deck = game.decks["elias-r1-hard"];
    expect(deck?.order[deck.next]).not.toBe(cardId);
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
