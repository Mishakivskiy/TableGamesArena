import { z } from "zod";

const wordEntrySchema = z.object({
  id: z.string(),
  text: z.string(),
  cefr: z.union([
    z.literal("A1"),
    z.literal("A2"),
    z.literal("B1"),
    z.literal("B2"),
    z.literal("C1"),
    z.literal(""),
  ]),
  rank: z.number().optional(),
  topic: z.string().optional(),
  flags: z.array(z.string()).default([]),
  source: z.union([z.literal("C1"), z.literal("unrated-picked")]).optional(),
  /** R5/R7 bucket (C1 / unrated / tech / A1). */
  level: z
    .union([
      z.literal("A1"),
      z.literal("C1"),
      z.literal("unrated"),
      z.literal("tech"),
    ])
    .optional(),
  category: z.string().optional(),
  sources: z.array(z.string()).optional(),
  rankSentinel: z.boolean().optional(),
  /** R7 Turkish: Ukrainian / English glosses + Wikidata QID. */
  uk: z.string().optional(),
  en: z.string().optional(),
  wikidata: z.string().optional(),
  forbidden: z.tuple([z.string(), z.string(), z.string(), z.string()]).optional(),
  generated: z.boolean().optional(),
  reviewed: z.boolean().optional(),
  warnSameRoot: z.array(z.string()).optional(),
});

const personEntrySchema = z.object({
  id: z.string(),
  name_uk: z.string(),
  first_uk: z.string(),
  last_uk: z.string(),
  name_en: z.string().optional(),
  wikidata: z.string(),
  sitelinks: z.number(),
  occupation: z.array(z.string()).default([]),
  country: z.array(z.string()).default([]),
  born: z.string().optional(),
  died: z.string().optional(),
  scope: z.union([z.literal("ua"), z.literal("world")]),
  flags: z.array(z.string()).default([]),
});

export const packSchema = z.object({
  id: z.string(),
  version: z.string(),
  lang: z.union([z.literal("uk"), z.literal("en"), z.literal("tr")]),
  round: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
  ]),
  name: z.string(),
  generatedAt: z.string(),
  license: z.string().optional(),
  attribution: z.array(z.string()).optional(),
  needsReview: z.boolean().optional(),
  entries: z.array(z.union([wordEntrySchema, personEntrySchema])),
});

export const manifestSchema = z.object({
  generatedAt: z.string().optional(),
  packs: z.array(
    z.object({
      id: z.string(),
      version: z.string(),
      file: z.string(),
      sha256: z.string().optional(),
      bytes: z.number().optional(),
      gzipBytes: z.number().optional(),
      entries: z.number().optional(),
    }),
  ),
});

export type Manifest = z.infer<typeof manifestSchema>;
