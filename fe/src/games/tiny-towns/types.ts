export type Resource = "WOOD" | "WHEAT" | "BRICK" | "GLASS" | "STONE";

export type CellView =
  | { kind: "EMPTY" }
  | { kind: "RESOURCE"; resource: Resource }
  | {
      kind: "BUILDING";
      buildingId: string;
      cardId: string;
      builtOrder: number;
      storedResources?: Resource[];
      statueResource?: Resource;
      scoreSnapshot?: number;
    };

export type CardInfoView = {
  id: string;
  name: string;
  category: string;
  pattern: ReadonlyArray<ReadonlyArray<Resource | null>>;
  text?: string;
  needsFeeding: boolean;
  placementRule: string;
};

export type CellRef = { row: number; col: number };

export type BuildMatchOption = {
  patternCells: CellRef[];
  placeOptions: CellRef[];
};

export type BuildCardOption = {
  cardId: string;
  matches: BuildMatchOption[];
};

export type ScoreEntryView = {
  playerId: string;
  total: number;
  breakdown: Record<string, number>;
  /** 4×4 VP per cell after scoring (sum equals total). */
  cellScores?: number[][];
  tieBreak: {
    masterBuilderTurns: number;
    emptySquares: number;
    cottages: number;
  };
};

export type PendingPrompt =
  | {
      kind: "BANK_RESOURCE" | "FACTORY_RESOURCE";
      playerId: string;
      buildingId: string;
    }
  | { kind: "ARCHITECT_REPLACE"; playerId: string }
  | { kind: "GROVE_PLACE"; playerId: string }
  | { kind: "OPALEYE_PICK"; playerId: string }
  | { kind: "OPALEYE_PLACE"; playerId: string; cardId: string };

export type ResourceSourceView =
  | { kind: "MASTER_BUILDER"; playerId: string }
  | { kind: "MAYOR_DECK" }
  | { kind: "FREE_CHOICE" }
  | { kind: "SOLO_FACE_UP" };

export type TinyTownsView = {
  mode: "STANDARD" | "TOWN_HALL" | "SOLO" | string;
  phase: "SETUP" | "NAME" | "PLACE" | "BUILD" | "END";
  round: number;
  namedResource: Resource | null;
  activeCards: Record<string, string>;
  cards: CardInfoView[];
  buildOptions: BuildCardOption[];
  patternReady?: Array<{ cardId: string; matchCount: number }>;
  you: {
    id: string;
    seat: number;
    town: CellView[][];
    completed: boolean;
    monumentOffer?: [string, string];
    monumentCardId?: string;
    monumentBuilt: boolean;
    cavern: Resource[];
    opaleyeCards?: string[];
    placedThisRound: boolean;
    buildClosed: boolean;
  } | null;
  opponents: Array<{
    id: string;
    seat: number;
    town: CellView[][];
    completed: boolean;
    monumentBuilt: boolean;
    cavernCount: number;
    placedThisRound: boolean;
    buildClosed: boolean;
  }>;
  masterBuilderPlayerId: string | null;
  mayorPlayerId: string | null;
  resourceSource: ResourceSourceView | null;
  resourceDeck: {
    faceUp: Resource[];
    drawCount: number;
    discardCount: number;
  } | null;
  pendingPrompt: PendingPrompt | null;
  scores: {
    entries: ScoreEntryView[];
    winners: string[];
  } | null;
};

export type PlayerLabel = {
  id: string;
  displayName: string;
  avatarEmoji: string;
};

export const RESOURCES: Resource[] = [
  "WOOD",
  "WHEAT",
  "BRICK",
  "GLASS",
  "STONE",
];

export const RESOURCE_SHORT: Record<Resource, string> = {
  WOOD: "WD",
  WHEAT: "WH",
  BRICK: "BR",
  GLASS: "GL",
  STONE: "ST",
};

export function cellKey(c: CellRef): string {
  return `${c.row},${c.col}`;
}
