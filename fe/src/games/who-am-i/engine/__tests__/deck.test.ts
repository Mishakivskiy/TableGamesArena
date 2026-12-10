import { describe, expect, it } from "vitest";
import { drawCard, excludeUsed, filterByDifficulty, removeFromPool } from "../deck";
import { createSeededRandom } from "../random";
import type { RandomSource } from "../types";
import { TEAMS, afterFlash, card, poolOf, started, step, toActive } from "./helpers";

function mixedPool(perLevel: number) {
  const cards = [];
  let n = 1;
  for (const difficulty of [1, 2, 3] as const) {
    for (let i = 0; i < perLevel; i += 1) cards.push(card(n++, { difficulty }));
  }
  return poolOf(cards);
}

function levels(items: ReturnType<typeof poolOf>): number[] {
  return [...new Set(items.map((p) => p.card.difficulty))].sort();
}

describe("filterByDifficulty", () => {
  const pool = mixedPool(30);

  it("easy keeps only level 1, medium 1–2, hard and mix keep all", () => {
    expect(levels(filterByDifficulty(pool, "easy").items)).toEqual([1]);
    expect(levels(filterByDifficulty(pool, "medium").items)).toEqual([1, 2]);
    expect(levels(filterByDifficulty(pool, "hard").items)).toEqual([1, 2, 3]);
    expect(levels(filterByDifficulty(pool, "mix").items)).toEqual([1, 2, 3]);
    expect(filterByDifficulty(pool, "easy").expanded).toBe(false);
  });

  it("expands one level when fewer than minCount cards match", () => {
    const small = mixedPool(5);
    const easy = filterByDifficulty(small, "easy", 20);
    expect(easy.expanded).toBe(true);
    expect(levels(easy.items)).toEqual([1, 2]);

    const medium = filterByDifficulty(small, "medium", 20);
    expect(medium.expanded).toBe(true);
    expect(levels(medium.items)).toEqual([1, 2, 3]);
  });
});

describe("excludeUsed / removeFromPool", () => {
  it("drops cards already used for their pack", () => {
    const pool = [...poolOf([card(1), card(2)], "a"), ...poolOf([card(1)], "b")];
    const left = excludeUsed(pool, new Map([["a", new Set(["wd:Q1"])]]));
    expect(left.map((p) => `${p.packId}:${p.card.id}`)).toEqual([
      "a:wd:Q2",
      "b:wd:Q1",
    ]);
  });

  it("removeFromPool only removes the matching pack + entry", () => {
    const pool = [...poolOf([card(1)], "a"), ...poolOf([card(1)], "b")];
    expect(removeFromPool(pool, "a", "wd:Q1").map((p) => p.packId)).toEqual(["b"]);
  });
});

describe("drawCard", () => {
  it("returns null for an empty pool", () => {
    expect(drawCard([], "mix", createSeededRandom("x"))).toBeNull();
  });

  it("non-mix modes pick uniformly via nextInt", () => {
    const pool = poolOf([card(1), card(2), card(3)]);
    const fixed: RandomSource = {
      counter: 0,
      nextInt: () => 2,
      nextFloat: () => 0,
      shuffle: (xs) => xs,
    };
    expect(drawCard(pool, "easy", fixed)?.card.id).toBe("wd:Q3");
  });

  it("mix weights by popularity + 10", () => {
    const pool = poolOf([
      card(1, { popularity: 0 }),
      card(2, { popularity: 100 }),
    ]);
    const random = createSeededRandom("weights");
    let popular = 0;
    const N = 4_000;
    for (let i = 0; i < N; i += 1) {
      if (drawCard(pool, "mix", random)?.card.id === "wd:Q2") popular += 1;
    }
    // Expected share 110 / 120 ≈ 0.917.
    expect(popular / N).toBeGreaterThan(0.88);
    expect(popular / N).toBeLessThan(0.95);
  });
});

describe("live deck during play", () => {
  it("removes drawn cards and reshuffles from the pool when empty", () => {
    const pool = poolOf([card(1), card(2)]);
    let t = 10_000;
    let game = toActive(started(TEAMS, pool), pool, t);
    expect(game.deck).toHaveLength(1);

    game = step(game, { type: "guessed", now: (t += 100) }, pool).game;
    game = afterFlash(game, pool, t);
    expect(game.deck).toHaveLength(0);
    expect(game.turn?.card).toBeTruthy();

    game = step(game, { type: "guessed", now: (t += 100) }, pool).game;
    const res = step(game, { type: "tick", now: t + 1_000 }, pool);
    expect(res.effects.some((e) => e.kind === "deckReshuffled")).toBe(true);
    expect(res.game.deckReshuffled).toBe(true);
    expect(res.game.turn?.card).toBeTruthy();
    expect(res.game.deck).toHaveLength(1);
  });

  it("a skipped card goes back into the deck; a guessed one does not", () => {
    const pool = poolOf([card(1), card(2), card(3)]);
    let t = 10_000;
    let game = toActive(started(TEAMS, pool), pool, t);

    const skippedId = game.turn!.card!.id;
    const skip = step(game, { type: "skipped", now: (t += 100) }, pool);
    expect(skip.game.deck.some((d) => d.card.id === skippedId)).toBe(true);
    expect(skip.effects).toContainEqual({
      kind: "returnToDeck",
      packId: "test-pack",
      packVersion: "1.0.0",
      entryId: skippedId,
    });

    game = afterFlash(skip.game, pool, t);
    const guessedId = game.turn!.card!.id;
    game = step(game, { type: "guessed", now: (t += 100) }, pool).game;
    expect(game.deck.some((d) => d.card.id === guessedId)).toBe(false);
  });

  it("timer expiry with a card enters last-word mode (keep guessing)", () => {
    const pool = poolOf([card(1), card(2), card(3)]);
    const t = 10_000;
    const game = toActive(started(TEAMS, pool), pool, t);
    const onScreen = game.turn!.card!.id;

    const res = step(game, { type: "tick", now: game.turn!.endsAt }, pool);
    expect(res.game.phase).toBe("ACTIVE");
    expect(res.game.turn?.lastWord).toBe(true);
    expect(res.game.turn?.card?.id).toBe(onScreen);
    expect(res.effects.some((e) => e.kind === "sound" && e.name === "buzzer")).toBe(true);
  });

  it("answering the last word ends the turn and scores it", () => {
    const pool = poolOf([card(1), card(2), card(3)]);
    let t = 10_000;
    let game = toActive(started(TEAMS, pool), pool, t);
    game = step(game, { type: "tick", now: game.turn!.endsAt }, pool).game;
    expect(game.turn?.lastWord).toBe(true);

    game = step(game, { type: "guessed", now: (t = game.turn!.endsAt + 100) }, pool).game;
    expect(game.phase).toBe("FLASH");
    expect(game.turn?.lastWord).toBe(true);
    expect(game.turn?.results.at(-1)?.outcome).toBe("GUESSED");

    game = afterFlash(game, pool, t);
    expect(game.phase).toBe("TURN_REVIEW");
    expect(game.teams![game.turn!.teamIndex!].score).toBe(1);
  });
});
