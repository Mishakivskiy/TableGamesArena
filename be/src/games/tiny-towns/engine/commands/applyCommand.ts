import type {
  ApplyResult,
  CommandMeta,
  ValidationResult,
} from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import {
  applyBuild,
  applyEndBuild,
  validateBuild,
  validateEndBuild,
} from './build.js';
import { fail } from './helpers.js';
import {
  applyMonumentImmediate,
  validateMonumentImmediate,
} from './monumentImmediate.js';
import {
  applyChooseMonument,
  validateChooseMonument,
} from './chooseMonument.js';
import {
  applyChooseSoloResource,
  applyRevealResource,
  validateChooseSoloResource,
  validateRevealResource,
} from './deckName.js';
import { applyNameResource, validateNameResource } from './nameResource.js';
import {
  applyPlace,
  applyPlaceCavern,
  applyPlaceFactory,
  applyPlaceStatue,
  applyPlaceWarehouse,
  validatePlace,
  validatePlaceCavern,
  validatePlaceFactory,
  validatePlaceStatue,
  validatePlaceWarehouse,
} from './place.js';

export function validateCommand(
  state: TinyTownsState,
  cmd: TinyTownsCommand,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase === 'END') {
    return fail('GAME_OVER', 'Game has ended');
  }

  switch (cmd.type) {
    case 'tt/choose-monument':
      return validateChooseMonument(state, cmd, meta);
    case 'tt/name-resource':
      return validateNameResource(state, cmd, meta);
    case 'tt/place':
      return validatePlace(state, cmd, meta);
    case 'tt/place-cavern':
      return validatePlaceCavern(state, cmd, meta);
    case 'tt/place-factory':
      return validatePlaceFactory(state, cmd, meta);
    case 'tt/place-warehouse':
      return validatePlaceWarehouse(state, cmd, meta);
    case 'tt/place-statue':
      return validatePlaceStatue(state, cmd, meta);
    case 'tt/build':
      return validateBuild(state, cmd, meta);
    case 'tt/end-build':
      return validateEndBuild(state, cmd, meta);
    case 'tt/monument-immediate':
      return validateMonumentImmediate(state, cmd, meta);
    case 'tt/reveal-resource':
      return validateRevealResource(state, cmd, meta);
    case 'tt/choose-solo-resource':
      return validateChooseSoloResource(state, cmd, meta);
    case 'tt/complete-ack':
      return okCompleteAck(state, meta);
    default:
      return fail('UNKNOWN_COMMAND', 'Unknown command');
  }
}

function okCompleteAck(
  state: TinyTownsState,
  meta: CommandMeta,
): ValidationResult {
  const player = state.players.find((p) => p.id === meta.playerId);
  if (!player) return fail('NOT_IN_GAME', 'Player is not in this game');
  if (!player.completed && state.phase !== 'END') {
    return fail('NOT_COMPLETED', 'Player has not completed yet');
  }
  return { ok: true };
}

export function applyCommand(
  state: TinyTownsState,
  cmd: TinyTownsCommand,
  meta: CommandMeta,
): ApplyResult<TinyTownsState, TinyTownsEvent> {
  switch (cmd.type) {
    case 'tt/choose-monument':
      return applyChooseMonument(state, cmd, meta);
    case 'tt/name-resource':
      return applyNameResource(state, cmd, meta);
    case 'tt/place':
      return applyPlace(state, cmd, meta);
    case 'tt/place-cavern':
      return applyPlaceCavern(state, cmd, meta);
    case 'tt/place-factory':
      return applyPlaceFactory(state, cmd, meta);
    case 'tt/place-warehouse':
      return applyPlaceWarehouse(state, cmd, meta);
    case 'tt/place-statue':
      return applyPlaceStatue(state, cmd, meta);
    case 'tt/build':
      return applyBuild(state, cmd, meta);
    case 'tt/end-build':
      return applyEndBuild(state, cmd, meta);
    case 'tt/monument-immediate':
      return applyMonumentImmediate(state, cmd, meta);
    case 'tt/reveal-resource':
      return applyRevealResource(state, cmd, meta);
    case 'tt/choose-solo-resource':
      return applyChooseSoloResource(state, cmd, meta);
    case 'tt/complete-ack':
      return { state, events: [] };
    default:
      return { state, events: [] };
  }
}
