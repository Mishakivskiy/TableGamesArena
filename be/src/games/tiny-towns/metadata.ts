import type { GameSummary } from '../../game-runtime/registry/index.js';

/** Registry metadata only; gameplay lives in the (future) Tiny Towns plugin. */
export const tinyTownsSummary: GameSummary = {
  id: 'tiny-towns',
  version: '0.0.0',
  minPlayers: 1, // SOLO mode
  maxPlayers: 6,
};
