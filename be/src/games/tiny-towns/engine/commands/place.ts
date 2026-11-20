import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import type { Resource } from '../../schemas/resources.js';
import { inBounds } from '../grid.js';
import type { PlayerState, TinyTownsEvent, TinyTownsState } from '../state.js';
import {
  activePlayers,
  bankBannedResources,
  cellEmpty,
  cloneState,
  fail,
  findBuilding,
  factoriesHolding,
  namedByOther,
  ok,
  requireActivePlayer,
} from './helpers.js';
import { maybeEnterBuild } from './phases.js';

type PlaceCmd = Extract<TinyTownsCommand, { type: 'tt/place' }>;
type CavernCmd = Extract<TinyTownsCommand, { type: 'tt/place-cavern' }>;
type FactoryCmd = Extract<TinyTownsCommand, { type: 'tt/place-factory' }>;
type WarehouseCmd = Extract<TinyTownsCommand, { type: 'tt/place-warehouse' }>;
type StatueCmd = Extract<TinyTownsCommand, { type: 'tt/place-statue' }>;

type PlaceGate =
  | { ok: false; code: string; message: string }
  | { ok: true; player: PlayerState };

function basePlaceCheck(state: TinyTownsState, meta: CommandMeta): PlaceGate {
  if (state.phase !== 'PLACE') {
    return { ok: false, code: 'WRONG_PHASE', message: 'Not in PLACE phase' };
  }
  const player = requireActivePlayer(state, meta.playerId);
  if (!('id' in player)) {
    return player as { ok: false; code: string; message: string };
  }
  if (player.placedThisRound) {
    return { ok: false, code: 'ALREADY_PLACED', message: 'Already placed this round' };
  }
  return { ok: true, player };
}

export function validatePlace(
  state: TinyTownsState,
  cmd: PlaceCmd,
  meta: CommandMeta,
): ValidationResult {
  const base = basePlaceCheck(state, meta);
  if (!base.ok) return base;
  const { row, col } = cmd.payload.cell;
  if (!inBounds(row, col)) return fail('OOB', 'Cell out of bounds');
  if (!cellEmpty(base.player.town, row, col)) {
    return fail('CELL_OCCUPIED', 'Cell is not empty');
  }

  if (state.resourceSource?.kind === 'FREE_CHOICE') {
    if (!cmd.payload.resource) {
      return fail('RESOURCE_REQUIRED', 'Free-choice round needs a resource');
    }
    if (base.player.cannotBeMasterBuilder) {
      const remaining = activePlayers(state);
      if (remaining.length > 1) {
        return fail(
          'FORT_BLOCKS_FREE',
          'Fort Ironweed blocks free-choice rounds while others remain',
        );
      }
    }
    if (bankBannedResources(base.player).has(cmd.payload.resource)) {
      return fail(
        'BANK_BANNED',
        `Cannot choose ${cmd.payload.resource} (Bank)`,
      );
    }
  } else if (!state.namedResource) {
    return fail('NO_NAMED_RESOURCE', 'No resource has been named');
  }
  return ok();
}

export function applyPlace(
  state: TinyTownsState,
  cmd: PlaceCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const resource: Resource =
    state.resourceSource?.kind === 'FREE_CHOICE'
      ? cmd.payload.resource!
      : state.namedResource!;
  const { row, col } = cmd.payload.cell;
  player.town[row][col] = { kind: 'RESOURCE', resource };
  player.placedThisRound = true;
  const events: TinyTownsEvent[] = [
    { type: 'PLACED', playerId: meta.playerId, row, col, resource },
  ];
  maybeEnterBuild(next, events);
  return { state: next, events };
}

export function validatePlaceCavern(
  state: TinyTownsState,
  _cmd: CavernCmd,
  meta: CommandMeta,
): ValidationResult {
  const base = basePlaceCheck(state, meta);
  if (!base.ok) return base;
  if (!state.options.cavernRule) {
    return fail('CAVERN_DISABLED', 'Cavern rule is off');
  }
  if (!namedByOther(state, meta.playerId)) {
    return fail('CAVERN_SELF', 'Cavern only for resources named by others');
  }
  if (base.player.cavern.length >= 2) {
    return fail('CAVERN_FULL', 'Cavern already holds 2 cubes');
  }
  if (!state.namedResource) return fail('NO_NAMED_RESOURCE', 'No named resource');
  return ok();
}

export function applyPlaceCavern(
  state: TinyTownsState,
  _cmd: CavernCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  player.cavern.push(state.namedResource!);
  player.placedThisRound = true;
  const events: TinyTownsEvent[] = [];
  maybeEnterBuild(next, events);
  return { state: next, events };
}

export function validatePlaceFactory(
  state: TinyTownsState,
  cmd: FactoryCmd,
  meta: CommandMeta,
): ValidationResult {
  const base = basePlaceCheck(state, meta);
  if (!base.ok) return base;
  if (!namedByOther(state, meta.playerId)) {
    return fail('FACTORY_SELF', 'Factory only when another names the resource');
  }
  if (!state.namedResource) return fail('NO_NAMED_RESOURCE', 'No named resource');
  const holding = factoriesHolding(base.player, state.namedResource);
  if (!holding.includes(cmd.payload.factoryBuildingId)) {
    return fail('FACTORY_MISMATCH', 'Factory does not hold the named resource');
  }
  if (cmd.payload.resource === state.namedResource) {
    return fail('FACTORY_SAME', 'Must place a different resource');
  }
  const { row, col } = cmd.payload.cell;
  if (!cellEmpty(base.player.town, row, col)) {
    return fail('CELL_OCCUPIED', 'Cell is not empty');
  }
  return ok();
}

export function applyPlaceFactory(
  state: TinyTownsState,
  cmd: FactoryCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const { row, col } = cmd.payload.cell;
  player.town[row][col] = {
    kind: 'RESOURCE',
    resource: cmd.payload.resource,
  };
  player.placedThisRound = true;
  const events: TinyTownsEvent[] = [
    {
      type: 'PLACED',
      playerId: meta.playerId,
      row,
      col,
      resource: cmd.payload.resource,
    },
  ];
  maybeEnterBuild(next, events);
  return { state: next, events };
}

export function validatePlaceWarehouse(
  state: TinyTownsState,
  cmd: WarehouseCmd,
  meta: CommandMeta,
): ValidationResult {
  const base = basePlaceCheck(state, meta);
  if (!base.ok) return base;
  if (!namedByOther(state, meta.playerId)) {
    return fail('WAREHOUSE_SELF', 'Warehouse only when another names');
  }
  if (!state.namedResource) return fail('NO_NAMED_RESOURCE', 'No named resource');
  const found = findBuilding(base.player.town, cmd.payload.warehouseBuildingId);
  if (!found || found.cell.cardId !== 'WAREHOUSE') {
    return fail('WAREHOUSE_MISSING', 'Warehouse not found');
  }
  const stored = found.cell.storedResources ?? [];
  if (stored.length >= 3 && !cmd.payload.ejectTo) {
    return fail('WAREHOUSE_FULL', 'Warehouse full — must eject a cube to swap');
  }
  if (cmd.payload.ejectTo) {
    const { row, col } = cmd.payload.ejectTo;
    if (!cellEmpty(base.player.town, row, col)) {
      return fail('EJECT_OCCUPIED', 'Eject target is not empty');
    }
    if (stored.length === 0) {
      return fail('WAREHOUSE_EMPTY', 'Nothing to eject');
    }
  }
  return ok();
}

export function applyPlaceWarehouse(
  state: TinyTownsState,
  cmd: WarehouseCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const found = findBuilding(player.town, cmd.payload.warehouseBuildingId)!;
  const stored = [...(found.cell.storedResources ?? [])];
  if (cmd.payload.ejectTo && stored.length) {
    const ejected = stored.shift()!;
    const { row, col } = cmd.payload.ejectTo;
    player.town[row][col] = { kind: 'RESOURCE', resource: ejected };
  }
  stored.push(state.namedResource!);
  found.cell.storedResources = stored.slice(0, 3);
  player.town[found.row][found.col] = found.cell;
  player.placedThisRound = true;
  const events: TinyTownsEvent[] = [];
  maybeEnterBuild(next, events);
  return { state: next, events };
}

export function validatePlaceStatue(
  state: TinyTownsState,
  cmd: StatueCmd,
  meta: CommandMeta,
): ValidationResult {
  const base = basePlaceCheck(state, meta);
  if (!base.ok) return base;
  if (!namedByOther(state, meta.playerId)) {
    return fail('STATUE_SELF', 'Statue only when another names');
  }
  if (!state.namedResource) return fail('NO_NAMED_RESOURCE', 'No named resource');
  if (
    base.player.monumentCardId !== 'STATUE_OF_THE_BONDMAKER' ||
    !base.player.monumentBuilt
  ) {
    return fail('NO_STATUE', 'Statue of the Bondmaker not built');
  }
  const { row, col } = cmd.payload.cell;
  const cell = base.player.town[row]?.[col];
  if (!cell || cell.kind !== 'BUILDING' || cell.cardId !== 'COTTAGE') {
    return fail('NOT_COTTAGE', 'Must place on a Cottage square');
  }
  if (cell.statueResource) {
    return fail('COTTAGE_FULL', 'Cottage already holds a statue cube');
  }
  return ok();
}

export function applyPlaceStatue(
  state: TinyTownsState,
  cmd: StatueCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const { row, col } = cmd.payload.cell;
  const cell = player.town[row][col];
  if (cell.kind === 'BUILDING') {
    cell.statueResource = state.namedResource!;
  }
  player.placedThisRound = true;
  const events: TinyTownsEvent[] = [];
  maybeEnterBuild(next, events);
  return { state: next, events };
}
