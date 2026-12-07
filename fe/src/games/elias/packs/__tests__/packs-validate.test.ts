import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { manifestSchema, packSchema } from "../schema";

const PACK_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../public/games/elias/packs",
);

describe("elias public packs", () => {
  it("manifest lists 7 packs and each file validates", () => {
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(PACK_DIR, "manifest.json"), "utf8")),
    );
    expect(manifest.packs).toHaveLength(7);

    for (const meta of manifest.packs) {
      const raw = JSON.parse(
        readFileSync(join(PACK_DIR, meta.file), "utf8"),
      );
      const pack = packSchema.parse(raw);
      expect(pack.id).toBe(meta.id);
      expect(pack.version).toBe(meta.version);
      expect(pack.entries.length).toBeGreaterThan(0);
      if (meta.entries != null) {
        expect(pack.entries).toHaveLength(meta.entries);
      }
    }

    const byId = Object.fromEntries(manifest.packs.map((p) => [p.id, p]));
    expect(byId["elias-r3-people"]?.version).toBe("1.1.0");
    expect(byId["elias-r3-people"]?.entries).toBe(790);
    expect(byId["elias-r5-very-hard"]?.version).toBe("1.1.0");
    expect(byId["elias-r5-very-hard"]?.entries).toBe(769);
    expect(byId["elias-r7-turkish"]?.version).toBe("1.0.0");
    expect(byId["elias-r7-turkish"]?.entries).toBe(53);
  });

  it("R7 Turkish pack is tr / round 7 with uk glosses", () => {
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(PACK_DIR, "manifest.json"), "utf8")),
    );
    const meta = manifest.packs.find((p) => p.id === "elias-r7-turkish")!;
    const pack = packSchema.parse(
      JSON.parse(readFileSync(join(PACK_DIR, meta.file), "utf8")),
    );
    expect(pack.lang).toBe("tr");
    expect(pack.round).toBe(7);
    expect(pack.entries).toHaveLength(53);
    const first = pack.entries[0]!;
    expect("text" in first && first.text).toBeTruthy();
    expect("uk" in first && first.uk).toBeTruthy();
  });

  it("R5 entries expose level buckets", () => {
    const manifest = manifestSchema.parse(
      JSON.parse(readFileSync(join(PACK_DIR, "manifest.json"), "utf8")),
    );
    const meta = manifest.packs.find((p) => p.id === "elias-r5-very-hard")!;
    const pack = packSchema.parse(
      JSON.parse(readFileSync(join(PACK_DIR, meta.file), "utf8")),
    );

    const levels = new Map<string, number>();
    for (const entry of pack.entries) {
      if (!("level" in entry) || !entry.level) continue;
      levels.set(entry.level, (levels.get(entry.level) ?? 0) + 1);
    }
    expect(levels.get("C1")).toBe(211);
    expect(levels.get("unrated")).toBe(146);
    expect(levels.get("tech")).toBe(412);
  });
});
