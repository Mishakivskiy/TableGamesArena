import { createSeededRandom } from "../random";
import { applyAndSyncCounter, startGame } from "../reducer";
import type { Command, Deps, Entry, Game, Pack, Settings } from "../types";

export function word(
  id: string,
  text: string,
  extra: Partial<Entry> = {},
): Entry {
  return {
    id,
    text,
    cefr: "B2",
    rank: 100,
    flags: [],
    ...extra,
  } as Entry;
}

export function makePack(
  id: string,
  round: 1 | 2 | 3 | 4 | 5 | 6 | 7,
  entries: Entry[],
): Pack {
  return {
    id,
    version: "1.0.0",
    lang: round === 6 ? "en" : round === 7 ? "tr" : "uk",
    round,
    name: id,
    generatedAt: "2026-12-07",
    entries,
  };
}

export function testPacks(count = 40): Record<string, Pack> {
  const mk = (prefix: string, round: 1 | 2 | 3 | 4 | 5 | 6 | 7, n: number) =>
    makePack(
      prefix,
      round,
      Array.from({ length: n }, (_, i) => {
        if (round === 2) {
          return {
            id: `${prefix}:${i}`,
            text: `word${i}`,
            cefr: "B1",
            rank: i,
            flags: [],
            forbidden: ["a", "b", "c", "d"] as [string, string, string, string],
            generated: true as const,
            reviewed: false,
          };
        }
        if (round === 3) {
          return {
            id: `wd:Q${i}`,
            name_uk: `Імʼя${i} Прізвище${i}`,
            first_uk: `Імʼя${i}`,
            last_uk: `Прізвище${i}`,
            wikidata: `Q${i}`,
            sitelinks: 100 + i,
            occupation: [],
            country: [],
            scope: "world" as const,
            flags: [],
          };
        }
        if (round === 7) {
          return word(`${prefix}:${i}`, `tr${i}`, {
            cefr: "A1",
            level: "A1",
            uk: `укр${i}`,
            en: `en${i}`,
            category: i % 2 === 0 ? "animals" : "food",
          });
        }
        const cefr =
          round === 1
            ? i % 2 === 0
              ? "B2"
              : "B1"
            : round === 5
              ? i < n / 2
                ? "C1"
                : ""
              : round === 6
                ? i % 2 === 0
                  ? "A1"
                  : "A2"
                : "A1";
        return word(`${prefix}:${i}`, `w${i}`, {
          cefr,
          rank: 1000 + i,
          source: round === 5 && cefr === "" ? "unrated-picked" : undefined,
        });
      }),
    );

  return {
    "elias-r1-hard": mk("elias-r1-hard", 1, count),
    "elias-r2-taboo": mk("elias-r2-taboo", 2, count),
    "elias-r3-people": mk("elias-r3-people", 3, count),
    "elias-r4-drawing": mk("elias-r4-drawing", 4, count),
    "elias-r5-very-hard": mk("elias-r5-very-hard", 5, count),
    "elias-r6-english": mk("elias-r6-english", 6, count),
    "elias-r7-turkish": mk("elias-r7-turkish", 7, count),
  };
}

export function deps(
  packs: Record<string, Pack>,
  seed = "test",
  now = 1_000_000,
  counter = 0,
): Deps {
  return {
    now,
    packs,
    random: createSeededRandom(seed, counter),
  };
}

export function run(
  game: Game,
  cmd: Command,
  d: Deps,
): Game {
  return applyAndSyncCounter(game, cmd, d).game;
}

export function startWith(
  settings: Partial<Settings>,
  packs = testPacks(),
  seed = "test",
): { game: Game; deps: Deps } {
  const d = deps(packs, seed);
  const { game } = startGame(settings, d, seed);
  return { game, deps: { ...d, random: createSeededRandom(seed, game.rngCounter) } };
}

/** Advance from ROUND_INTRO to TURN_ACTIVE with first card (timed rounds). */
export function toTimedActive(game: Game, d: Deps, t0 = 1_000_000): Game {
  let g = game;
  g = run(g, { type: "continue" }, d);
  g = run(g, { type: "handOffAck" }, d);
  g = run(g, { type: "ready", now: t0 }, d);
  g = run(g, { type: "tick", now: t0 + 3000 }, { ...d, now: t0 + 3000 });
  return g;
}
