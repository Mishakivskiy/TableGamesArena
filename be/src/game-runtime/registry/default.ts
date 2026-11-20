import { tinyTownsSummary } from '../../games/tiny-towns/metadata.js';
import { GameRegistry } from './index.js';

export function createDefaultRegistry(): GameRegistry {
  return new GameRegistry().register(tinyTownsSummary);
}
