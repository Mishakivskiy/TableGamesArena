import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_PACK_IDS } from "../../storage/lobby";
import { WhoAmIManifestSchema, WhoAmIPackSchema } from "../schema";

const PACK_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../public/games/who-am-i/packs",
);

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(PACK_DIR, file), "utf8"));
}

describe("who-am-i public packs", () => {
  const manifest = WhoAmIManifestSchema.parse(readJson("manifest.json"));

  it("manifest lists all 19 pack files on disk", () => {
    expect(manifest.packs).toHaveLength(19);
    const onDisk = readdirSync(PACK_DIR)
      .filter((f) => f.endsWith(".json") && f !== "manifest.json")
      .sort();
    expect(manifest.packs.map((p) => p.file).sort()).toEqual(onDisk);
    expect(new Set(manifest.packs.map((p) => p.id)).size).toBe(19);
  });

  it("every pack validates and matches its manifest entry", () => {
    for (const meta of manifest.packs) {
      const pack = WhoAmIPackSchema.parse(readJson(meta.file));
      expect(pack.id).toBe(meta.id);
      expect(pack.version).toBe(meta.version);
      expect(pack.name).toBe(meta.name);
      expect(pack.entries).toHaveLength(meta.entries);
    }
  });

  it("entry ids are unique within each pack", () => {
    for (const meta of manifest.packs) {
      const pack = WhoAmIPackSchema.parse(readJson(meta.file));
      const ids = pack.entries.map((e) => e.id);
      expect(new Set(ids).size, meta.id).toBe(ids.length);
    }
  });

  it("default lobby packs exist in the manifest", () => {
    const ids = new Set(manifest.packs.map((p) => p.id));
    for (const id of DEFAULT_PACK_IDS) expect(ids.has(id), id).toBe(true);
  });
});
