import { z } from 'zod';
import { CellSchema, ResourceSchema } from './resources.js';

export const TinyTownsCommandTypeSchema = z.enum([
  'tt/choose-monument',
  'tt/name-resource',
  'tt/reveal-resource',
  'tt/choose-solo-resource',
  'tt/place',
  'tt/place-cavern',
  'tt/place-factory',
  'tt/place-warehouse',
  'tt/place-statue',
  'tt/build',
  'tt/end-build',
  'tt/monument-immediate',
  'tt/complete-ack',
]);
export type TinyTownsCommandType = z.infer<typeof TinyTownsCommandTypeSchema>;

export const NameResourcePayloadSchema = z.object({
  resource: ResourceSchema,
});

export const ChooseMonumentPayloadSchema = z.object({
  cardId: z.string().min(1),
});

/** Mayor draws the next card from the Town Hall deck (server-authoritative). */
export const RevealResourcePayloadSchema = z.object({});

/** Solo: pick one of the three face-up resource cards by index. */
export const ChooseSoloResourcePayloadSchema = z.object({
  cardIndex: z.number().int().min(0).max(2),
});

export const PlacePayloadSchema = z.object({
  cell: CellSchema,
  /** Required on Town Hall free-choice rounds; ignored when resource was named. */
  resource: ResourceSchema.optional(),
});

export const PlaceCavernPayloadSchema = z.object({});

export const PlaceFactoryPayloadSchema = z.object({
  cell: CellSchema,
  /** Replacement resource (must differ from the named one). */
  resource: ResourceSchema,
  factoryBuildingId: z.string().min(1),
});

export const PlaceWarehousePayloadSchema = z.object({
  warehouseBuildingId: z.string().min(1),
  /** Optional: cube removed from warehouse onto the board. */
  ejectTo: CellSchema.optional(),
});

export const PlaceStatuePayloadSchema = z.object({
  cell: CellSchema, // must be a Cottage square
});

export const BuildPayloadSchema = z.object({
  cardId: z.string().min(1),
  /** Cells whose resources (or Trading Posts) form the pattern. */
  patternCells: z.array(CellSchema).min(1),
  /** Where the wooden building is placed. */
  placeAt: CellSchema,
});

export const EndBuildPayloadSchema = z.object({});

export const MonumentImmediatePayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('architect-replace'),
    replacements: z
      .array(
        z.object({
          buildingId: z.string().min(1),
          newCardId: z.string().min(1),
        }),
      )
      .max(2),
  }),
  z.object({
    kind: z.literal('grove-place'),
    cardId: z.string().min(1),
    placeAt: CellSchema,
  }),
  z.object({
    kind: z.literal('opaleye-pick'),
    cardIds: z.array(z.string().min(1)).length(3),
  }),
  z.object({
    kind: z.literal('opaleye-place'),
    placeAt: CellSchema,
  }),
  z.object({
    kind: z.literal('bank-resource'),
    resource: ResourceSchema,
  }),
  z.object({
    kind: z.literal('factory-resource'),
    resource: ResourceSchema,
  }),
  z.object({
    kind: z.literal('skip'),
  }),
]);

export const CompleteAckPayloadSchema = z.object({});

export const TinyTownsCommandSchemas = {
  'tt/choose-monument': ChooseMonumentPayloadSchema,
  'tt/name-resource': NameResourcePayloadSchema,
  'tt/reveal-resource': RevealResourcePayloadSchema,
  'tt/choose-solo-resource': ChooseSoloResourcePayloadSchema,
  'tt/place': PlacePayloadSchema,
  'tt/place-cavern': PlaceCavernPayloadSchema,
  'tt/place-factory': PlaceFactoryPayloadSchema,
  'tt/place-warehouse': PlaceWarehousePayloadSchema,
  'tt/place-statue': PlaceStatuePayloadSchema,
  'tt/build': BuildPayloadSchema,
  'tt/end-build': EndBuildPayloadSchema,
  'tt/monument-immediate': MonumentImmediatePayloadSchema,
  'tt/complete-ack': CompleteAckPayloadSchema,
} as const;

export const TinyTownsCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('tt/choose-monument'),
    payload: ChooseMonumentPayloadSchema,
  }),
  z.object({ type: z.literal('tt/name-resource'), payload: NameResourcePayloadSchema }),
  z.object({ type: z.literal('tt/reveal-resource'), payload: RevealResourcePayloadSchema }),
  z.object({
    type: z.literal('tt/choose-solo-resource'),
    payload: ChooseSoloResourcePayloadSchema,
  }),
  z.object({ type: z.literal('tt/place'), payload: PlacePayloadSchema }),
  z.object({ type: z.literal('tt/place-cavern'), payload: PlaceCavernPayloadSchema }),
  z.object({ type: z.literal('tt/place-factory'), payload: PlaceFactoryPayloadSchema }),
  z.object({ type: z.literal('tt/place-warehouse'), payload: PlaceWarehousePayloadSchema }),
  z.object({ type: z.literal('tt/place-statue'), payload: PlaceStatuePayloadSchema }),
  z.object({ type: z.literal('tt/build'), payload: BuildPayloadSchema }),
  z.object({ type: z.literal('tt/end-build'), payload: EndBuildPayloadSchema }),
  z.object({
    type: z.literal('tt/monument-immediate'),
    payload: MonumentImmediatePayloadSchema,
  }),
  z.object({ type: z.literal('tt/complete-ack'), payload: CompleteAckPayloadSchema }),
]);
export type TinyTownsCommand = z.infer<typeof TinyTownsCommandSchema>;
