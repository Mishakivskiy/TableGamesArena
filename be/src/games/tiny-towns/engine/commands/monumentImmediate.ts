import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import type { Resource } from '../../schemas/resources.js';
import { allCells } from '../grid.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import {
  bankBannedResources,
  cloneState,
  fail,
  findBuilding,
  isActiveCard,
  ok,
} from './helpers.js';
import { drainOpaleyeQueue, placeOpaleyeBuilding } from './opaleye.js';
import { maybeEndBuildPhase } from './phases.js';

type ImmCmd = Extract<TinyTownsCommand, { type: 'tt/monument-immediate' }>;

export function validateMonumentImmediate(
  state: TinyTownsState,
  cmd: ImmCmd,
  meta: CommandMeta,
): ValidationResult {
  const prompt = state.pendingPrompt;
  if (!prompt || prompt.playerId !== meta.playerId) {
    return fail('NO_PROMPT', 'No pending prompt for this player');
  }

  const payload = cmd.payload;
  if (payload.kind === 'skip') {
    if (
      prompt.kind === 'BANK_RESOURCE' ||
      prompt.kind === 'FACTORY_RESOURCE' ||
      prompt.kind === 'OPALEYE_PLACE'
    ) {
      return fail('PROMPT_REQUIRED', 'This prompt cannot be skipped');
    }
    return ok();
  }

  if (payload.kind === 'bank-resource' || payload.kind === 'factory-resource') {
    const expected =
      payload.kind === 'bank-resource' ? 'BANK_RESOURCE' : 'FACTORY_RESOURCE';
    if (prompt.kind !== expected) {
      return fail('PROMPT_MISMATCH', 'Wrong prompt response');
    }
    if (prompt.kind === 'BANK_RESOURCE') {
      const player = state.players.find((p) => p.id === meta.playerId)!;
      if (bankBannedResources(player).has(payload.resource)) {
        return fail('BANK_DUP', 'Resource already on another Bank');
      }
    }
    return ok();
  }

  if (payload.kind === 'architect-replace') {
    if (prompt.kind !== 'ARCHITECT_REPLACE') {
      return fail('PROMPT_MISMATCH', 'Wrong prompt response');
    }
    for (const rep of payload.replacements) {
      if (!isActiveCard(state, rep.newCardId)) {
        return fail('INVALID_REPLACE', 'Replacement must be an active building');
      }
    }
    return ok();
  }

  if (payload.kind === 'grove-place') {
    if (prompt.kind !== 'GROVE_PLACE') {
      return fail('PROMPT_MISMATCH', 'Wrong prompt response');
    }
    if (!isActiveCard(state, payload.cardId)) {
      return fail('INVALID_GROVE', 'Must place an active building type');
    }
    const player = state.players.find((p) => p.id === meta.playerId)!;
    const cell = player.town[payload.placeAt.row]?.[payload.placeAt.col];
    if (!cell || cell.kind !== 'EMPTY') {
      return fail('NOT_EMPTY', 'Grove placement needs an empty square');
    }
    return ok();
  }

  if (payload.kind === 'opaleye-pick') {
    if (prompt.kind !== 'OPALEYE_PICK') {
      return fail('PROMPT_MISMATCH', 'Wrong prompt response');
    }
    const unique = new Set(payload.cardIds);
    if (unique.size !== 3) return fail('OPALEYE_UNIQUE', 'Pick 3 unique buildings');
    for (const id of payload.cardIds) {
      if (!isActiveCard(state, id)) {
        return fail('OPALEYE_CARD', 'Opaleye picks must be active buildings');
      }
    }
    return ok();
  }

  if (payload.kind === 'opaleye-place') {
    if (prompt.kind !== 'OPALEYE_PLACE') {
      return fail('PROMPT_MISMATCH', 'Wrong prompt response');
    }
    const player = state.players.find((p) => p.id === meta.playerId)!;
    const cell = player.town[payload.placeAt.row]?.[payload.placeAt.col];
    if (!cell || cell.kind !== 'EMPTY') {
      return fail('NOT_EMPTY', 'Opaleye placement needs an empty square');
    }
    if (!player.opaleyeCards?.includes(prompt.cardId)) {
      return fail('OPALEYE_GONE', 'Card no longer on Opaleye’s Watch');
    }
    return ok();
  }

  return fail('UNKNOWN_PROMPT', 'Unhandled prompt');
}

export function applyMonumentImmediate(
  state: TinyTownsState,
  cmd: ImmCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const prompt = next.pendingPrompt!;
  const player = next.players.find((p) => p.id === meta.playerId)!;
  const payload = cmd.payload;
  const events: TinyTownsEvent[] = [];

  if (payload.kind === 'bank-resource' || payload.kind === 'factory-resource') {
    if (prompt.kind === 'BANK_RESOURCE' || prompt.kind === 'FACTORY_RESOURCE') {
      const found = findBuilding(player.town, prompt.buildingId);
      if (found) {
        found.cell.storedResources = [payload.resource as Resource];
        player.town[found.row][found.col] = found.cell;
      }
    }
  } else if (payload.kind === 'architect-replace') {
    for (const rep of payload.replacements) {
      for (const [r, c] of allCells()) {
        const cell = player.town[r][c];
        if (cell.kind === 'BUILDING' && cell.buildingId === rep.buildingId) {
          if (cell.cardId === 'WAREHOUSE' && cell.storedResources?.length) {
            cell.storedResources = undefined;
          }
          cell.cardId = rep.newCardId;
          player.town[r][c] = cell;
        }
      }
    }
  } else if (payload.kind === 'grove-place') {
    const { row, col } = payload.placeAt;
    player.town[row][col] = {
      kind: 'BUILDING',
      buildingId: `bld_${next.nextBuildingId++}`,
      cardId: payload.cardId,
      builtOrder: next.nextBuiltOrder++,
    };
  } else if (payload.kind === 'opaleye-pick') {
    player.opaleyeCards = payload.cardIds.slice();
  } else if (payload.kind === 'opaleye-place' && prompt.kind === 'OPALEYE_PLACE') {
    placeOpaleyeBuilding(
      next,
      meta.playerId,
      prompt.cardId,
      payload.placeAt,
      events,
    );
  }

  next.pendingPrompt = null;
  drainOpaleyeQueue(next, events);
  // Prompt may have been the only thing holding BUILD open after everyone closed.
  if (next.phase === 'BUILD') {
    maybeEndBuildPhase(next, events);
  }
  return { state: next, events };
}
