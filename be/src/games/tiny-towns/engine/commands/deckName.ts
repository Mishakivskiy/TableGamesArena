import type { CommandMeta, ValidationResult } from '../../../../game-runtime/contracts/plugin.js';
import type { TinyTownsCommand } from '../../schemas/commands.js';
import { drawResourceCard } from '../deck.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import { cloneState, fail, markUnplaceablePlayers, ok } from './helpers.js';
import { maybeEnterBuild } from './phases.js';

type RevealCmd = Extract<TinyTownsCommand, { type: 'tt/reveal-resource' }>;
type SoloCmd = Extract<TinyTownsCommand, { type: 'tt/choose-solo-resource' }>;

function beginPlaceRound(
  next: TinyTownsState,
  resource: TinyTownsState['namedResource'],
  events: TinyTownsEvent[],
  by: string | null,
): void {
  next.namedResource = resource;
  next.phase = 'PLACE';
  for (const p of next.players) {
    p.placedThisRound = p.completed;
    p.buildClosed = false;
    p.builtThisRound = false;
  }
  if (resource) {
    events.push({ type: 'NAMED', resource, by });
  }
  events.push({ type: 'PHASE', phase: 'PLACE', round: next.round });
  markUnplaceablePlayers(next, events);
  maybeEnterBuild(next, events);
}

export function validateRevealResource(
  state: TinyTownsState,
  _cmd: RevealCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'NAME') return fail('WRONG_PHASE', 'Not in NAME phase');
  if (state.mode !== 'TOWN_HALL') {
    return fail('WRONG_MODE', 'tt/reveal-resource is only for TOWN_HALL');
  }
  if (state.resourceSource?.kind !== 'MAYOR_DECK') {
    return fail('WRONG_SOURCE', 'Not a Mayor-draw round');
  }
  if (state.mayorPlayerId !== meta.playerId) {
    return fail('NOT_MAYOR', 'Only the Mayor may reveal a resource');
  }
  if (!state.resourceDeck) {
    return fail('NO_DECK', 'Resource deck missing');
  }
  return ok();
}

export function applyRevealResource(
  state: TinyTownsState,
  _cmd: RevealCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const deck = next.resourceDeck!;
  const resource = drawResourceCard(next, deck);
  const events: TinyTownsEvent[] = [];
  beginPlaceRound(next, resource, events, meta.playerId);
  return { state: next, events };
}

export function validateChooseSoloResource(
  state: TinyTownsState,
  cmd: SoloCmd,
  meta: CommandMeta,
): ValidationResult {
  if (state.phase !== 'NAME') return fail('WRONG_PHASE', 'Not in NAME phase');
  if (state.mode !== 'SOLO') {
    return fail('WRONG_MODE', 'tt/choose-solo-resource is only for SOLO');
  }
  if (state.resourceSource?.kind !== 'SOLO_FACE_UP') {
    return fail('WRONG_SOURCE', 'Not a solo face-up round');
  }
  const player = state.players.find((p) => p.id === meta.playerId);
  if (!player || player.completed) {
    return fail('NOT_ACTIVE', 'Player is not active');
  }
  if (!state.resourceDeck) {
    return fail('NO_DECK', 'Resource deck missing');
  }
  const idx = cmd.payload.cardIndex;
  if (idx < 0 || idx >= state.resourceDeck.faceUp.length) {
    return fail('BAD_INDEX', 'Invalid face-up card index');
  }
  return ok();
}

export function applyChooseSoloResource(
  state: TinyTownsState,
  cmd: SoloCmd,
  meta: CommandMeta,
): { state: TinyTownsState; events: TinyTownsEvent[] } {
  const next = cloneState(state);
  const deck = next.resourceDeck!;
  const idx = cmd.payload.cardIndex;
  const chosen = deck.faceUp[idx]!;
  deck.faceUp.splice(idx, 1);
  const replacement = drawResourceCard(next, deck);
  deck.faceUp.push(replacement);
  deck.draw.push(chosen);

  const events: TinyTownsEvent[] = [];
  beginPlaceRound(next, chosen, events, meta.playerId);
  return { state: next, events };
}
