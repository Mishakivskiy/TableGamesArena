import {
  WhoAmIManifestSchema,
  WhoAmIPackSchema,
  type WhoAmIManifest,
  type WhoAmIPack,
} from "./schema";

const PACK_BASE = "/games/who-am-i/packs";

const packCache = new Map<string, WhoAmIPack>();
let manifestPromise: Promise<WhoAmIManifest> | null = null;

export async function loadManifest(): Promise<WhoAmIManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch(`${PACK_BASE}/manifest.json`, {
      cache: "no-cache",
    })
      .then((r) => {
        if (!r.ok) throw new Error(`manifest ${r.status}`);
        return r.json();
      })
      .then((json) => WhoAmIManifestSchema.parse(json))
      .catch((err) => {
        manifestPromise = null;
        throw err;
      });
  }
  return manifestPromise;
}

export async function loadPack(packId: string): Promise<WhoAmIPack> {
  const cached = packCache.get(packId);
  if (cached) return cached;

  const manifest = await loadManifest();
  const meta = manifest.packs.find((p) => p.id === packId);
  if (!meta) throw new Error(`Unknown pack ${packId}`);

  const res = await fetch(`${PACK_BASE}/${meta.file}`, {
    cache: "force-cache",
  });
  if (!res.ok) {
    const retry = await fetch(`${PACK_BASE}/${meta.file}`, {
      cache: "no-cache",
    });
    if (!retry.ok) throw new Error(`Cannot load pack ${packId}`);
    const pack = WhoAmIPackSchema.parse(await retry.json());
    packCache.set(packId, pack);
    return pack;
  }

  const pack = WhoAmIPackSchema.parse(await res.json());
  packCache.set(packId, pack);
  return pack;
}

export async function loadPacks(packIds: string[]): Promise<WhoAmIPack[]> {
  return Promise.all(packIds.map((id) => loadPack(id)));
}

export function getCachedPack(packId: string): WhoAmIPack | undefined {
  return packCache.get(packId);
}

export function clearPackCache(): void {
  packCache.clear();
  manifestPromise = null;
}
