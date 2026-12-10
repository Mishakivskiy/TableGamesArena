import { z } from "zod";

export const WhoAmICardSchema = z.object({
  id: z.string().regex(/^wd:Q\d+$/),
  text: z.string().min(1),
  category: z.string().min(1),
  popularity: z.number().int().min(0).max(100),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  sitelinks: z.number().int().nonnegative(),
  views: z.number().int().nonnegative(),
  views_uk: z.number().int().nonnegative(),
  wikidata: z.string().regex(/^Q\d+$/),
  hint: z.string().optional(),
  name_en: z.string().optional(),
  born: z.string().optional(),
  year: z.string().optional(),
  scope: z.enum(["ua", "world"]).optional(),
});

export const WhoAmIPackSchema = z.object({
  id: z.string(),
  version: z.string(),
  lang: z.literal("uk"),
  game: z.literal("who-am-i"),
  mode: z.string(),
  name: z.string(),
  generatedAt: z.string(),
  license: z.string(),
  licenseNote: z.string().optional(),
  attribution: z.array(z.string()).optional(),
  viewsWindow: z.string().optional(),
  popularityFormula: z.string().optional(),
  difficulty: z.string().optional(),
  needsReview: z.boolean().optional(),
  entries: z.array(WhoAmICardSchema).min(1),
});

export const WhoAmIManifestSchema = z.object({
  generatedAt: z.string(),
  game: z.literal("who-am-i"),
  packs: z
    .array(
      z.object({
        id: z.string(),
        version: z.string(),
        file: z.string(),
        name: z.string(),
        category: z.string(),
        sha256: z.string(),
        bytes: z.number().int(),
        gzipBytes: z.number().int(),
        entries: z.number().int(),
      }),
    )
    .min(1),
});

export type WhoAmICard = z.infer<typeof WhoAmICardSchema>;
export type WhoAmIPack = z.infer<typeof WhoAmIPackSchema>;
export type WhoAmIManifest = z.infer<typeof WhoAmIManifestSchema>;
