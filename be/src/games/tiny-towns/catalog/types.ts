import type { Resource } from '../schemas/resources.js';

/**
 * Building category (card colour / card-back symbol).
 * Exactly one card per category (except COTTAGE and MONUMENT) is active per game.
 */
export type BuildingCategory =
  | 'COTTAGE'
  | 'RED'
  | 'GREY'
  | 'ORANGE'
  | 'GREEN'
  | 'YELLOW'
  | 'BLACK'
  | 'MONUMENT';

/** Categories that are dealt one-of-four at setup (everything except Cottage / monuments). */
export type DealtBuildingCategory = Exclude<
  BuildingCategory,
  'COTTAGE' | 'MONUMENT'
>;

/** Where the constructed building may be placed (docs 03 §4). */
export type PlacementRule = 'ON_PATTERN_SQUARE' | 'ANY_EMPTY_SQUARE';

/**
 * Discriminant the scoring engine switches on (implemented later).
 * `FEEDER` = red building (0 VP, feeds Cottages); `NONE` = no VP printed.
 */
export type ScoringKind =
  | 'COTTAGE'
  | 'FEEDER'
  | 'NONE'
  // grey
  | 'FOUNTAIN'
  | 'MILLSTONE'
  | 'SHED'
  | 'WELL'
  // orange
  | 'ABBEY'
  | 'CHAPEL'
  | 'CLOISTER'
  | 'TEMPLE'
  // green
  | 'ALMSHOUSE'
  | 'FEAST_HALL'
  | 'INN'
  | 'TAVERN'
  // yellow
  | 'BAKERY'
  | 'MARKET'
  | 'TAILOR'
  | 'THEATER'
  // black
  | 'BANK'
  | 'TRADING_POST'
  | 'WAREHOUSE'
  // monuments
  | 'ARCHITECTS_GUILD'
  | 'ARCHIVE_OF_THE_SECOND_AGE'
  | 'BARRETT_CASTLE'
  | 'CATHEDRAL_OF_CATERINA'
  | 'FORT_IRONWEED'
  | 'GROVE_UNIVERSITY'
  | 'MANDRAS_PALACE'
  | 'SHRINE_OF_THE_ELDER_TREE'
  | 'SILVA_FORUM'
  | 'THE_STARLOOM';

/** Row-major, top row first, `null` = cell is not part of the shape. */
export type PatternShape = readonly (readonly (Resource | null)[])[];

export interface CardDefinition {
  /** Stable id, e.g. 'COTTAGE', 'FARM', 'ARCHITECTS_GUILD'. */
  readonly id: string;
  readonly name: string;
  readonly category: BuildingCategory;
  /** As printed on the card; may be rotated / mirrored when building. */
  readonly pattern: PatternShape;
  /** Card carries the feed icon (Cottage, Barrett Castle). */
  readonly needsFeeding: boolean;
  readonly placementRule: PlacementRule;
  readonly scoringKind: ScoringKind;
  /** Card text (informational). */
  readonly text?: string;
}
