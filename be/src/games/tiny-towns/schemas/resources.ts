import { z } from 'zod';

export const ResourceSchema = z.enum([
  'WOOD',
  'WHEAT',
  'BRICK',
  'GLASS',
  'STONE',
]);
export type Resource = z.infer<typeof ResourceSchema>;

export const CellSchema = z.object({
  row: z.number().int().min(0).max(3),
  col: z.number().int().min(0).max(3),
});
export type Cell = z.infer<typeof CellSchema>;
