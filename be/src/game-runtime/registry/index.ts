import type { GameId } from '../../shared/types/ids.js';

/** Metadata the registry exposes over HTTP (`GET /games`). Mirrors `GameSummary` in docs/architecture/game-runtime.md. */
export interface GameSummary {
  id: GameId;
  version: string;
  minPlayers: number;
  maxPlayers: number;
}

/**
 * Metadata-only registry (stub). Once game plugins exist, register a full `GamePlugin`
 * (see ../contracts/plugin.ts) and derive the summary from it.
 */
export class GameRegistry {
  private readonly games = new Map<GameId, GameSummary>();

  register(summary: GameSummary): this {
    if (this.games.has(summary.id)) throw new Error(`Game already registered: ${summary.id}`);
    this.games.set(summary.id, summary);
    return this;
  }

  get(id: string): GameSummary | undefined {
    return this.games.get(id as GameId);
  }

  list(): GameSummary[] {
    return [...this.games.values()];
  }
}
