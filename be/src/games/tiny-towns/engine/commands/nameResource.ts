import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import {
  bankBannedResources,
  cloneState,
  fail,
  getPlayer,
  markUnplaceablePlayers,
  ok,
} from './helpers.js';
import { maybeEnterBuild } from './phases.js';

type NameCmd = Extract<TinyTownsCommand, { type: 'tt/name-resource' }>;

export function validateNameResource(
  state: TinyTownsState,
  cmd: NameCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'NAME') return fail('WRONG_PHASE', 'Not in NAME phase');
  if (state.mode !== 'STANDARD') {
    return fail('WRONG_MODE', 'tt/name-resource is only for STANDARD mode');
  }
  if (state.masterBuilderPlayerId !== meta.playerId) {
    return fail('NOT_MASTER_BUILDER', 'Only the Master Builder may name a resource');
  }
  const player = getPlayer(state, meta.playerId);
  if (!player || player.completed) {
    return fail('PLAYER_COMPLETED', 'Master Builder is not active');
  }
  const banned = bankBannedResources(player);
  if (banned.has(cmd.payload.resource)) {
    return fail('BANK_BANNED', `Cannot name ${cmd.payload.resource} (Bank)`);
  }
  // If all 5 banned, they shouldn't be MB (D3) — still block any name
  if (banned.size >= 5) {
    return fail('BANK_ALL_BANNED', 'No legal resource to name');
  }
  return ok();
}

export function applyNameResource(
  state: TinyTownsState,
  cmd: NameCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = getPlayer(next, meta.playerId)!;
  player.masterBuilderTurns += 1;
  next.namedResource = cmd.payload.resource;
  next.phase = 'PLACE';
  next.resourceSource = { kind: 'MASTER_BUILDER', playerId: meta.playerId };
  for (const p of next.players) {
    p.placedThisRound = p.completed;
    p.buildClosed = false;
    p.builtThisRound = false;
  }
  const events: TinyTownsEvent[] = [
    { type: 'NAMED', resource: cmd.payload.resource, by: meta.playerId },
    { type: 'PHASE', phase: 'PLACE', round: next.round },
  ];
  markUnplaceablePlayers(next, events);
  maybeEnterBuild(next, events);
  return { state: next, events };
}
