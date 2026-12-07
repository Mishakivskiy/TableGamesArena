import type { Pack } from "../engine";
import { manifestSchema, packSchema, type Manifest } from "./schema";

const PACK_BASE = "/games/elias/packs";

const packCache = new Map<string, Pack>();
let manifestPromise: Promise<Manifest> | null = null;

export async function loadManifest(): Promise<Manifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(`${PACK_BASE}/manifest.json`, {
      cache: "no-cache",
    })
      .then((r) => {
        if (!r.ok) throw new Error(`manifest ${r.status}`);
        return r.json();
      })
      .then((json) => manifestSchema.parse(json))
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export async function loadPack(packId: string): Promise<Pack> {
  const cached = packCache.get(packId);
  if (cached) return cached;

  const manifest = await loadManifest();
  const meta = manifest.packs.find((p) => p.id === packId);
  if (!meta) throw new Error(`Unknown pack ${packId}`);

  const res = await fetch(`${PACK_BASE}/${meta.file}`, {
    cache: "force-cache",
  });
  if (!res.ok) {
    // one retry
    const retry = await fetch(`${PACK_BASE}/${meta.file}`, {
      cache: "no-cache",
    });
    if (!retry.ok) throw new Error(`Cannot load pack ${packId}`);
    const json = await retry.json();
    const pack = packSchema.parse(json) as Pack;
    packCache.set(packId, pack);
    return pack;
  }

  const json = await res.json();
  const pack = packSchema.parse(json) as Pack;
  packCache.set(packId, pack);
  return pack;
}

export function getCachedPack(packId: string): Pack | undefined {
  return packCache.get(packId);
}

export function getCachedPacks(): Record<string, Pack> {
  const out: Record<string, Pack> = {};
  for (const [id, pack] of packCache) out[id] = pack;
  return out;
}

export function prefetchPack(packId: string): void {
  void loadPack(packId).catch(() => {
    /* ignore prefetch errors */
  });
}

export function clearPackCache(): void {
  packCache.clear();
  manifestPromise = null;
}
