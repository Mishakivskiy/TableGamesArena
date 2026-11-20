import type { CellView, Resource, TinyTownsView } from "./types";

export type WarehouseInfo = {
  buildingId: string;
  row: number;
  col: number;
  stored: Resource[];
};

export type CottageTarget = {
  row: number;
  col: number;
  hasStatue: boolean;
};

export function namedByOtherViewer(
  view: TinyTownsView,
  playerId: string,
): boolean {
  const src = view.resourceSource;
  if (!src) return false;
  if (src.kind === "MASTER_BUILDER") return src.playerId !== playerId;
  return src.kind === "MAYOR_DECK" || src.kind === "SOLO_FACE_UP";
}

export function listFactoriesHolding(
  town: CellView[][],
  named: Resource,
): Array<{ buildingId: string }> {
  const out: Array<{ buildingId: string }> = [];
  for (const row of town) {
    for (const cell of row) {
      if (
        cell.kind === "BUILDING" &&
        cell.cardId === "FACTORY" &&
        cell.storedResources?.[0] === named
      ) {
        out.push({ buildingId: cell.buildingId });
      }
    }
  }
  return out;
}

export function listWarehouses(town: CellView[][]): WarehouseInfo[] {
  const out: WarehouseInfo[] = [];
  town.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.kind === "BUILDING" && cell.cardId === "WAREHOUSE") {
        out.push({
          buildingId: cell.buildingId,
          row: r,
          col: c,
          stored: cell.storedResources ?? [],
        });
      }
    }),
  );
  return out;
}

export function listCottageTargets(town: CellView[][]): CottageTarget[] {
  const out: CottageTarget[] = [];
  town.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.kind === "BUILDING" && cell.cardId === "COTTAGE") {
        out.push({
          row: r,
          col: c,
          hasStatue: Boolean(cell.statueResource),
        });
      }
    }),
  );
  return out;
}

/** Resources banned by Banks on this town (cannot name / free-choose). */
export function bankBannedFromTown(town: CellView[][]): Set<Resource> {
  const banned = new Set<Resource>();
  for (const row of town) {
    for (const cell of row) {
      if (
        cell.kind === "BUILDING" &&
        cell.cardId === "BANK" &&
        cell.storedResources?.[0]
      ) {
        banned.add(cell.storedResources[0]);
      }
    }
  }
  return banned;
}
