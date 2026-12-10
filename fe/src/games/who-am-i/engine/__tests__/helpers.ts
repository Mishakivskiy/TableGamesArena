import type { WhoAmICard } from "../../packs/schema";
import { COUNTDOWN_MS, FLASH_MS, createLobbyGame } from "../createGame";
import type { PoolItem } from "../deck";
import { createSeededRandom } from "../random";
import { applyAndSyncCounter } from "../reducer";
import type { ApplyResult, Command, Game, Settings } from "../types";

export function card(
  n: number,
  overrides: Partial<WhoAmICard> = {},
): WhoAmICard {
  return {
    id: `wd:Q${n}`,
    text: `card ${n}`,
    category: "Тест",
    popularity: 50,
    difficulty: 1,
    sitelinks: 10,
    views: 100,
    views_uk: 10,
    wikidata: `Q${n}`,
    ...overrides,
  };
}

export function poolOf(
  cards: WhoAmICard[],
  packId = "test-pack",
  packVersion = "1.0.0",
): PoolItem[] {
  return cards.map((c) => ({ packId, packName: "Test", packVersion, card: c }));
}

/** Apply one command the way `useWhoAmIGame` does (fresh RNG from rngCounter). */
export function step(
  game: Game,
  cmd: Command,
  pool: PoolItem[],
  now = "now" in cmd && typeof cmd.now === "number" ? cmd.now : game.updatedAt,
): ApplyResult {
  return applyAndSyncCounter(game, cmd, {
    now,
    random: createSeededRandom(game.seed || "lobby", game.rngCounter),
    pool,
  });
}

export function run(game: Game, cmd: Command, pool: PoolItem[], now?: number): Game {
  return step(game, cmd, pool, now).game;
}

export const TEAMS: Partial<Settings> = {
  teamMode: "teams",
  teamNames: ["A", "B"],
  players: [["Ann"], ["Bob"]],
  turnSeconds: 30,
  turnsPerSide: 1,
};

export const FFA: Partial<Settings> = {
  teamMode: "ffa",
  players: ["Ann", "Bob", "Cid"],
  turnSeconds: 30,
  turnsPerSide: 1,
};

export function started(
  settings: Partial<Settings>,
  pool: PoolItem[],
  t0 = 1_000,
): Game {
  return run(
    createLobbyGame(settings, t0),
    { type: "start", now: t0, seed: "seed-1" },
    pool,
  );
}

/** HAND_OFF → FOREHEAD → COUNTDOWN → ACTIVE with a card on screen. */
export function toActive(game: Game, pool: PoolItem[], t: number): Game {
  let g = run(game, { type: "handOffAck" }, pool, t);
  g = run(g, { type: "foreheadAck" }, pool, t);
  return run(g, { type: "tick", now: t + COUNTDOWN_MS }, pool);
}

/** Resolve the flash at `t` (draws the next card or ends the turn). */
export function afterFlash(game: Game, pool: PoolItem[], t: number): Game {
  return run(game, { type: "tick", now: t + FLASH_MS }, pool);
}
