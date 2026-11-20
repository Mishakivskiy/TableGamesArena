import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import { cloneState, fail, ok } from './helpers.js';

type ChooseCmd = Extract<TinyTownsCommand, { type: 'tt/choose-monument' }>;

export function validateChooseMonument(
  state: TinyTownsState,
  cmd: ChooseCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'SETUP') {
    return fail('WRONG_PHASE', 'Not in SETUP phase');
  }
  const player = state.players.find((p) => p.id === meta.playerId);
  if (!player) return fail('NOT_IN_GAME', 'Player is not in this game');
  if (player.monumentCardId) {
    return fail('ALREADY_CHOSEN', 'Monument already chosen');
  }
  if (!player.monumentOffer?.includes(cmd.payload.cardId)) {
    return fail('NOT_IN_OFFER', 'Card is not in your monument offer');
  }
  return ok();
}

export function applyChooseMonument(
  state: TinyTownsState,
  cmd: ChooseCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const player = next.players.find((p) => p.id === meta.playerId)!;
  player.monumentCardId = cmd.payload.cardId;
  player.monumentOffer = undefined;

  const events: TinyTownsEvent[] = [];
  const waiting = next.players.some((p) => p.monumentOffer && !p.monumentCardId);
  if (!waiting) {
    next.phase = 'NAME';
    events.push({ type: 'PHASE', phase: 'NAME', round: next.round });
  }
  return { state: next, events };
}
