import { FIRST_GAME_BUILDING_SET } from '../schemas/options.js';
import { BUILDINGS } from './buildings.js';
import { MONUMENTS } from './monuments.js';
import type { BuildingCategory, CardDefinition } from './types.js';

export * from './types.js';
export * from './scoring-tables.js';
export { BUILDINGS } from './buildings.js';
export { MONUMENTS } from './monuments.js';

/** Every card (25 buildings + 12 monuments). */
export const ALL_CARDS: readonly CardDefinition[] = [
  ...BUILDINGS,
  ...MONUMENTS,
];

const CARDS_BY_ID: ReadonlyMap<string, CardDefinition> = new Map(
  ALL_CARDS.map((card) => [card.id, card]),
);

if (CARDS_BY_ID.size !== ALL_CARDS.length) {
  throw new Error('Tiny Towns catalog contains duplicate card ids');
}

export function getCard(id: string): CardDefinition | undefined {
  return CARDS_BY_ID.get(id);
}

export function hasCard(id: string): boolean {
  return CARDS_BY_ID.has(id);
}

/** Cards grouped by category (every category key is present). */
export const cardsByCategory: Readonly<
  Record<BuildingCategory, readonly CardDefinition[]>
> = {
  COTTAGE: [],
  RED: [],
  GREY: [],
  ORANGE: [],
  GREEN: [],
  YELLOW: [],
  BLACK: [],
  MONUMENT: [],
};
for (const card of ALL_CARDS) {
  (cardsByCategory[card.category] as CardDefinition[]).push(card);
}

/** First-game recommended set (rulebook p.2): single source is the options schema. */
export const FIRST_GAME_SET: readonly string[] = FIRST_GAME_BUILDING_SET;

for (const id of FIRST_GAME_SET) {
  if (!CARDS_BY_ID.has(id)) {
    throw new Error(`FIRST_GAME_SET references unknown card: ${id}`);
  }
}

/** Removed from the building deal in Solo mode (docs 04/05 H3). */
export const SOLO_BANNED_BUILDINGS: readonly string[] = ['INN', 'BANK'];

/** Removed from the monument pool in Solo mode (docs 05 H3). */
export const SOLO_BANNED_MONUMENTS: readonly string[] = [
  'FORT_IRONWEED',
  'OPALEYES_WATCH',
];
