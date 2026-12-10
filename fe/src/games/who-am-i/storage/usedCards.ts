const PREFIX = "whoami:used:";

function key(categoryOrPackId: string, packVersion: string): string {
  return `${PREFIX}${categoryOrPackId}:${packVersion}`;
}

export function loadUsedIds(
  packId: string,
  packVersion: string,
): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(key(packId, packVersion));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

export function saveUsedIds(
  packId: string,
  packVersion: string,
  ids: Set<string>,
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key(packId, packVersion), JSON.stringify([...ids]));
  } catch {
    /* quota / private */
  }
}

export function markUsed(
  packId: string,
  packVersion: string,
  entryId: string,
): void {
  const set = loadUsedIds(packId, packVersion);
  set.add(entryId);
  saveUsedIds(packId, packVersion, set);
}

export function unmarkUsed(
  packId: string,
  packVersion: string,
  entryId: string,
): void {
  const set = loadUsedIds(packId, packVersion);
  set.delete(entryId);
  saveUsedIds(packId, packVersion, set);
}

export function clearUsedForPack(packId: string, packVersion: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key(packId, packVersion));
  } catch {
    /* ignore */
  }
}

/** Drop history for every whoami:used:* key (lobby “reset”). */
export function clearAllUsedHistory(): void {
  if (typeof window === "undefined") return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) toRemove.push(k);
    }
    for (const k of toRemove) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

export function loadUsedMap(
  packs: Array<{ id: string; version: string }>,
): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const p of packs) {
    map.set(p.id, loadUsedIds(p.id, p.version));
  }
  return map;
}
