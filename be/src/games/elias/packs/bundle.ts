import type { Pack } from '../engine/types.js';
import manifestJson from './data/manifest.json';
import r1 from './data/elias-r1-hard.v1.0.0.json';
import r2 from './data/elias-r2-taboo.v1.1.0.json';
import r3 from './data/elias-r3-people.v1.1.0.json';
import r4 from './data/elias-r4-drawing.v1.1.0.json';
import r5 from './data/elias-r5-very-hard.v1.1.0.json';
import r6 from './data/elias-r6-english.v1.0.0.json';
import r7 from './data/elias-r7-turkish.v1.0.0.json';

const BY_FILE: Record<string, Pack> = {
  'elias-r1-hard.v1.0.0.json': r1 as Pack,
  'elias-r2-taboo.v1.1.0.json': r2 as Pack,
  'elias-r3-people.v1.1.0.json': r3 as Pack,
  'elias-r4-drawing.v1.1.0.json': r4 as Pack,
  'elias-r5-very-hard.v1.1.0.json': r5 as Pack,
  'elias-r6-english.v1.0.0.json': r6 as Pack,
  'elias-r7-turkish.v1.0.0.json': r7 as Pack,
};

const BY_ID = new Map<string, Pack>();

for (const meta of manifestJson.packs) {
  const pack = BY_FILE[meta.file];
  if (pack) BY_ID.set(meta.id, pack);
}

export function getPack(packId: string): Pack {
  const pack = BY_ID.get(packId);
  if (!pack) throw new Error(`Unknown pack ${packId}`);
  return pack;
}

export function getAllPacks(): Record<string, Pack> {
  const out: Record<string, Pack> = {};
  for (const [id, pack] of BY_ID) out[id] = pack;
  return out;
}
