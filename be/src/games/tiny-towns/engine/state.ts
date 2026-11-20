import type { BuildingCategory } from '../catalog/types.js';
import type { Resource } from '../schemas/resources.js';
import type { TinyTownsMode, TinyTownsOptions } from '../schemas/options.js';

export type Phase = 'SETUP' | 'NAME' | 'PLACE' | 'BUILD' | 'END';

export type ResourceSource =
  | { kind: 'MASTER_BUILDER'; playerId: string }
  | { kind: 'MAYOR_DECK' }
  | { kind: 'FREE_CHOICE' }
  | { kind: 'SOLO_FACE_UP' };

export type Cell =
  | { kind: 'EMPTY' }
  | { kind: 'RESOURCE'; resource: Resource }
  | {
      kind: 'BUILDING';
      buildingId: string;
      cardId: string;
      builtOrder: number;
      storedResources?: Resource[];
      /** Statue of the Bondmaker cube on a Cottage square. */
      statueResource?: Resource;
      /** Locked VP for Shrine of the Elder Tree at construction. */
      scoreSnapshot?: number;
    };

export type Town = Cell[][]; // 4x4

export interface PlayerState {
  id: string;
  seat: number;
  town: Town;
  /** Two dealt monuments; cleared after keep-one. */
  monumentOffer?: [string, string];
  monumentCardId?: string;
  monumentBuilt: boolean;
  /** Opaleye's Watch selected building types (when built). */
  opaleyeCards?: string[];
  cavern: Resource[];
  masterBuilderTurns: number;
  completed: boolean;
  completedRound?: number;
  cannotBeMasterBuilder: boolean;
  /** Set after tt/end-build this round. */
  buildClosed: boolean;
  /** Set after place this round. */
  placedThisRound: boolean;
  /** True if the player constructed ≥1 building this BUILD phase. */
  builtThisRound: boolean;
}

export interface ResourceDeckState {
  draw: Resource[];
  discard: Resource[];
  faceUp: Resource[];
}

export interface TinyTownsState {
  roomId: string;
  mode: TinyTownsMode;
  options: TinyTownsOptions;
  seed: string;
  round: number;
  phase: Phase;
  resourceSource: ResourceSource | null;
  namedResource: Resource | null;
  masterBuilderPlayerId: string | null;
  mayorPlayerId: string | null;
  /** Cottage + one per dealt category (no MONUMENT). */
  activeCards: Partial<Record<BuildingCategory, string>> & {
    COTTAGE: string;
  };
  players: PlayerState[];
  resourceDeck?: ResourceDeckState;
  /** Groups of player ids completing in the same round (Starloom). */
  completionOrder: string[][];
  nextBuildingId: number;
  nextBuiltOrder: number;
  pendingPrompt: PendingPrompt | null;
  /** Neighbor-build triggers waiting while another prompt is open. */
  opaleyeQueue: Array<{ playerId: string; cardId: string }>;
}

export type PendingPrompt =
  | {
      kind: 'BANK_RESOURCE' | 'FACTORY_RESOURCE';
      playerId: string;
      buildingId: string;
    }
  | {
      kind: 'ARCHITECT_REPLACE';
      playerId: string;
    }
  | {
      kind: 'GROVE_PLACE';
      playerId: string;
    }
  | {
      kind: 'OPALEYE_PICK';
      playerId: string;
    }
  | {
      kind: 'OPALEYE_PLACE';
      playerId: string;
      cardId: string;
    };

export type TinyTownsEvent =
  | { type: 'SETUP'; activeCards: string[]; seed: string }
  | { type: 'PHASE'; phase: Phase; round: number }
  | { type: 'NAMED'; resource: Resource; by: string | null }
  | { type: 'PLACED'; playerId: string; row: number; col: number; resource: Resource }
  | {
      type: 'AUTO_PLACED';
      playerId: string;
      reason: 'FULL_BOARD' | 'FORT_FREE_CHOICE' | 'COMPLETED';
    }
  | { type: 'BUILT'; playerId: string; cardId: string; row: number; col: number }
  | { type: 'COMPLETED'; playerId: string; round: number }
  | { type: 'GAME_END' };
