import { z } from 'zod';

/** First-game recommended set from the rulebook (p.2). */
export const FIRST_GAME_BUILDING_SET = [
  'COTTAGE',
  'CHAPEL',
  'FARM',
  'TAVERN',
  'WELL',
  'THEATER',
  'FACTORY',
] as const;

export const TinyTownsModeSchema = z.enum([
  'STANDARD',
  'TOWN_HALL',
  'SOLO',
]);
export type TinyTownsMode = z.infer<typeof TinyTownsModeSchema>;

export const TinyTownsOptionsSchema = z
  .object({
    mode: TinyTownsModeSchema.default('STANDARD'),
    cavernRule: z.boolean().default(true),
    monuments: z.boolean().default(true),
    /** If set, use this set of 7 cards instead of first-game / RNG deal. */
    fixedBuildingSet: z.array(z.string().min(1)).length(7).optional(),
    /** When true (and no fixedBuildingSet), deal one random card per category. */
    randomDeal: z.boolean().optional(),
    seed: z.string().min(1).optional(),
  })
  .superRefine((opts, ctx) => {
    if (opts.mode === 'SOLO' && opts.fixedBuildingSet) {
      const banned = new Set(['INN', 'BANK']);
      for (const id of opts.fixedBuildingSet) {
        if (banned.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Solo setup cannot include ${id}`,
            path: ['fixedBuildingSet'],
          });
        }
      }
    }
  });
export type TinyTownsOptions = z.infer<typeof TinyTownsOptionsSchema>;
