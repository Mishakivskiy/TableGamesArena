import { describe, expect, it } from "vitest";
import { createLobbyGame } from "../createGame";
import { createSeededRandom } from "../random";
import { apply } from "../reducer";
import type { Game } from "../types";
import { FFA, TEAMS, afterFlash, card, poolOf, run, started, step, toActive } from "./helpers";

const pool = poolOf(Array.from({ length: 20 }, (_, i) => card(i + 1)));

function playTurn(game: Game, outcomes: Array<"guessed" | "skipped">, t0: number): Game {
  let t = t0;
  let g = toActive(game, pool, t);
  for (const outcome of outcomes) {
    g = run(g, { type: outcome, now: (t += 100) }, pool);
    g = afterFlash(g, pool, t);
  }
  // Time up → last word on screen; skip it so the turn reaches review.
  g = run(g, { type: "tick", now: g.turn!.endsAt }, pool);
  if (g.phase === "ACTIVE" && g.turn?.lastWord && g.turn.card) {
    g = run(g, { type: "skipped", now: (t = g.turn.endsAt + 50) }, pool);
    g = afterFlash(g, pool, t);
  }
  return g;
}

describe("scoring", () => {
  it("start → guessed scores +1 for the guesser's team; skipped scores 0", () => {
    let t = 10_000;
    let game = toActive(started(TEAMS, pool), pool, t);
    expect(game.phase).toBe("ACTIVE");
    const team = game.turn!.teamIndex!;
    const seat = game.turn!.seatIndex;

    game = run(game, { type: "guessed", now: (t += 100) }, pool);
    expect(game.phase).toBe("FLASH");
    expect(game.turn?.flash?.outcome).toBe("GUESSED");
    expect(game.teams![team].score).toBe(1);
    expect(game.teams![1 - team]!.score).toBe(0);
    expect(game.scores[seat]).toBe(1);

    game = afterFlash(game, pool, t);
    expect(game.phase).toBe("ACTIVE");
    game = run(game, { type: "skipped", now: (t += 100) }, pool);
    expect(game.turn?.flash?.outcome).toBe("SKIPPED");
    expect(game.teams![team].score).toBe(1);
    expect(game.turn?.results.map((r) => r.outcome)).toEqual(["GUESSED", "SKIPPED"]);
  });

  it("fixResult toggles the team score and keeps the deck in sync", () => {
    const game = playTurn(started(TEAMS, pool), ["guessed", "skipped"], 10_000);
    expect(game.phase).toBe("TURN_REVIEW");
    const team = game.turn!.teamIndex!;
    const [guessedRow, skippedRow] = game.turn!.results;
    expect(game.teams![team].score).toBe(1);

    const flipUp = step(game, { type: "fixResult", index: 1, outcome: "GUESSED" }, pool);
    expect(flipUp.game.teams![team].score).toBe(2);
    expect(flipUp.game.deck.some((d) => d.card.id === skippedRow!.entryId)).toBe(false);
    expect(flipUp.effects.some((e) => e.kind === "markUsed" && e.entryId === skippedRow!.entryId)).toBe(true);

    const flipDown = step(flipUp.game, { type: "fixResult", index: 0, outcome: "SKIPPED" }, pool);
    expect(flipDown.game.teams![team].score).toBe(1);
    expect(flipDown.game.deck.some((d) => d.card.id === guessedRow!.entryId)).toBe(true);
    expect(flipDown.effects.some((e) => e.kind === "returnToDeck" && e.entryId === guessedRow!.entryId)).toBe(true);

    const same = step(flipDown.game, { type: "fixResult", index: 0, outcome: "SKIPPED" }, pool);
    expect(same.game.teams![team].score).toBe(1);
    expect(same.effects).toEqual([]);
  });

  it("team mode alternates teams and ends in RESULT", () => {
    let game = started(TEAMS, pool);
    const first = game.turn!.teamIndex;
    game = playTurn(game, ["guessed"], 10_000);
    game = run(game, { type: "confirmReview" }, pool, 50_000);
    expect(game.phase).toBe("HAND_OFF");
    expect(game.turn!.teamIndex).toBe(first === 0 ? 1 : 0);

    game = playTurn(game, ["guessed", "guessed"], 60_000);
    game = run(game, { type: "confirmReview" }, pool, 100_000);
    expect(game.phase).toBe("RESULT");
    expect(game.teams!.map((t) => t.score).sort()).toEqual([1, 2]);
  });

  it("FFA keeps per-player scores across turns", () => {
    let game = started(FFA, pool);
    expect(game.teams).toBeNull();
    const perTurn: Array<Array<"guessed" | "skipped">> = [
      ["guessed", "guessed"],
      ["skipped"],
      ["guessed", "skipped", "guessed", "guessed"],
    ];
    let t = 10_000;
    for (const outcomes of perTurn) {
      game = playTurn(game, outcomes, t);
      game = run(game, { type: "confirmReview" }, pool, (t += 50_000));
      t += 50_000;
    }
    expect(game.phase).toBe("RESULT");
    expect(game.scores).toEqual([2, 0, 3]);
  });

  it("can return to the lobby from RESULT with settings kept", () => {
    let game = started({ ...TEAMS, turnsPerSide: 1 }, pool);
    game = playTurn(game, [], 10_000);
    game = run(game, { type: "confirmReview" }, pool, 50_000);
    game = playTurn(game, [], 60_000);
    game = run(game, { type: "confirmReview" }, pool, 100_000);
    expect(game.phase).toBe("RESULT");

    const lobby = run(game, { type: "backToLobby" }, pool, 110_000);
    expect(lobby.phase).toBe("LOBBY");
    expect(lobby.settings.teamNames).toEqual(["A", "B"]);
  });

  it("does not write to the random source (getter-only counter)", () => {
    const lobby = createLobbyGame(TEAMS, 0);
    const random = createSeededRandom("frozen", 5);
    expect(() =>
      apply(lobby, { type: "start", now: 0, seed: "frozen" }, { now: 0, random, pool }),
    ).not.toThrow();
  });
});
