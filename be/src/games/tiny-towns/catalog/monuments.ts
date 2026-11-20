import type { CardDefinition } from './types.js';

/**
 * All 12 monuments described in the rulebook.
 * Source of truth: docs/games/tiny-towns/04_BUILDINGS_AND_SCORING.md
 *
 * Barrett Castle is category MONUMENT but is treated as 2 Cottages for scoring
 * (docs 03 §6, game-runtime §10 C8); that is engine logic, not catalog data.
 */
export const MONUMENTS: readonly CardDefinition[] = [
  {
    id: 'ARCHITECTS_GUILD',
    name: "Architect's Guild",
    category: 'MONUMENT',
    pattern: [
      [null, null, 'GLASS'],
      [null, 'WHEAT', 'STONE'],
      ['WOOD', 'BRICK', null],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'ARCHITECTS_GUILD',
    text: '1 VP. When constructed, replace up to 2 buildings in your town with any other building types.',
  },
  {
    id: 'ARCHIVE_OF_THE_SECOND_AGE',
    name: 'Archive of the Second Age',
    category: 'MONUMENT',
    pattern: [
      ['WHEAT', 'WHEAT'],
      ['BRICK', 'GLASS'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'ARCHIVE_OF_THE_SECOND_AGE',
    text: '1 VP for each unique building type (other than monument) in your town.',
  },
  {
    id: 'BARRETT_CASTLE',
    name: 'Barrett Castle',
    category: 'MONUMENT',
    pattern: [
      ['WHEAT', null, null, 'STONE'],
      ['WOOD', 'GLASS', 'GLASS', 'BRICK'],
    ],
    needsFeeding: true,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'BARRETT_CASTLE',
    text: '5 VP if fed. Counts as 2 Cottages.',
  },
  {
    id: 'CATHEDRAL_OF_CATERINA',
    name: 'Cathedral of Caterina',
    category: 'MONUMENT',
    pattern: [
      [null, 'WHEAT'],
      ['STONE', 'GLASS'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'CATHEDRAL_OF_CATERINA',
    text: '2 VP. Empty squares in your town are worth 0 VP (instead of -1 VP).',
  },
  {
    id: 'FORT_IRONWEED',
    name: 'Fort Ironweed',
    category: 'MONUMENT',
    pattern: [
      ['WHEAT', null, 'BRICK'],
      ['STONE', 'WOOD', 'STONE'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'FORT_IRONWEED',
    text: '7 VP. Unless you are the last player in the game, you can no longer take turns as Master Builder.',
  },
  {
    id: 'GROVE_UNIVERSITY',
    name: 'Grove University',
    category: 'MONUMENT',
    pattern: [
      [null, 'BRICK', null],
      ['STONE', 'GLASS', 'STONE'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'GROVE_UNIVERSITY',
    text: '3 VP. Immediately place a building on an empty square in your town.',
  },
  {
    id: 'MANDRAS_PALACE',
    name: 'Mandras Palace',
    category: 'MONUMENT',
    pattern: [
      ['WHEAT', 'GLASS'],
      ['BRICK', 'WOOD'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'MANDRAS_PALACE',
    text: '2 VP for each unique adjacent building type.',
  },
  {
    id: 'OPALEYES_WATCH',
    name: "Opaleye's Watch",
    category: 'MONUMENT',
    pattern: [
      ['WOOD', null, null, null],
      ['BRICK', 'GLASS', 'WHEAT', 'WHEAT'],
      ['STONE', null, null, null],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'NONE',
    text: 'Immediately place 3 unique buildings on this card. Whenever a player on the left or right of you constructs 1 of those buildings, take the building from here and place it on an empty square in your town.',
  },
  {
    id: 'SHRINE_OF_THE_ELDER_TREE',
    name: 'Shrine of the Elder Tree',
    category: 'MONUMENT',
    pattern: [
      ['BRICK', 'WHEAT', 'STONE'],
      ['WOOD', 'GLASS', 'WOOD'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'SHRINE_OF_THE_ELDER_TREE',
    text: 'VP based on the number of buildings in your town when constructed: 1→1, 2→2, 3→3, 4→4, 5→5, 6→8.',
  },
  {
    id: 'SILVA_FORUM',
    name: 'Silva Forum',
    category: 'MONUMENT',
    pattern: [
      [null, null, 'WHEAT', null],
      ['BRICK', 'BRICK', 'STONE', 'WOOD'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'SILVA_FORUM',
    text: '1 VP. +1 VP for each building in your largest contiguous group of buildings of the same type in your town.',
  },
  {
    id: 'THE_STARLOOM',
    name: 'The Starloom',
    category: 'MONUMENT',
    pattern: [
      ['GLASS', 'GLASS'],
      ['WOOD', 'WHEAT'],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'THE_STARLOOM',
    text: 'VP based on when you complete your town: 1st→6, 2nd→3, 3rd→2, 4th+→0.',
  },
  {
    id: 'STATUE_OF_THE_BONDMAKER',
    name: 'Statue of the Bondmaker',
    category: 'MONUMENT',
    pattern: [
      ['WOOD', 'STONE', 'STONE', 'GLASS'],
      ['WHEAT', null, null, null],
    ],
    needsFeeding: false,
    placementRule: 'ON_PATTERN_SQUARE',
    scoringKind: 'NONE',
    text: 'When another player names a resource, you may choose to place it on a square with a Cottage. Each of your Cottages can hold 1 resource.',
  },
];
