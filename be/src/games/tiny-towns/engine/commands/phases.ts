import { discardNamedResource } from '../deck.js';
import type { TinyTownsEvent, TinyTownsState } from '../state.js';
import { activePlayers, markUnplaceablePlayers, townFull } from './helpers.js';

/** After a place: if every active player placed, move to BUILD. */
export function maybeEnterBuild(
  state: TinyTownsState,
  events: TinyTownsEvent[],
): void {
  const active = activePlayers(state);
  if (active.length === 0) {
    finishGame(state, events);
    return;
  }
  if (active.every((p) => p.placedThisRound)) {
    state.phase = 'BUILD';
    for (const p of state.players) {
      p.buildClosed = p.completed;
      p.builtThisRound = false;
    }
    events.push({ type: 'PHASE', phase: 'BUILD', round: state.round });
  }
}

/** After end-build: if every active closed, resolve completion + pass hammer. */
export function maybeEndBuildPhase(
  state: TinyTownsState,
  events: TinyTownsEvent[],
): void {
  const active = activePlayers(state);
  if (active.length === 0) {
    finishGame(state, events);
    return;
  }
  if (!active.every((p) => p.buildClosed)) return;
  // Never leave BUILD while a reaction/prompt is still open (e.g. Opaleye).
  if (state.pendingPrompt || state.opaleyeQueue.length > 0) return;

  // Completion check (A5): full board + end-build ⇒ completed
  const newlyCompleted: string[] = [];
  for (const p of active) {
    if (townFull(p)) {
      p.completed = true;
      p.completedRound = state.round;
      newlyCompleted.push(p.id);
      events.push({ type: 'COMPLETED', playerId: p.id, round: state.round });
    }
  }
  if (newlyCompleted.length) {
    state.completionOrder.push(newlyCompleted);
  }

  if (activePlayers(state).length === 0) {
    finishGame(state, events);
    return;
  }

  advanceToNextRound(state, events);
}

function finishGame(state: TinyTownsState, events: TinyTownsEvent[]): void {
  state.phase = 'END';
  state.namedResource = null;
  events.push({ type: 'GAME_END' });
}

function advanceToNextRound(
  state: TinyTownsState,
  events: TinyTownsEvent[],
): void {
  discardNamedResource(state);
  state.round += 1;
  state.namedResource = null;
  for (const p of state.players) {
    p.placedThisRound = false;
    p.buildClosed = false;
    p.builtThisRound = false;
  }

  if (state.mode === 'STANDARD') {
    passMasterBuilder(state);
    state.phase = 'NAME';
    state.resourceSource = state.masterBuilderPlayerId
      ? { kind: 'MASTER_BUILDER', playerId: state.masterBuilderPlayerId }
      : null;
    events.push({ type: 'PHASE', phase: 'NAME', round: state.round });
    return;
  }

  if (state.mode === 'TOWN_HALL') {
    // Round pattern: 1,2 drawn; 3 free — using 1-based round after increment
    const slot = ((state.round - 1) % 3) + 1;
    if (slot === 3) {
      state.phase = 'PLACE';
      state.resourceSource = { kind: 'FREE_CHOICE' };
      state.namedResource = null;
      // Fort Ironweed: skip free-choice while other players remain
      const active = activePlayers(state);
      if (active.length > 1) {
        for (const p of active) {
          if (p.cannotBeMasterBuilder && !p.placedThisRound) {
            p.placedThisRound = true;
            events.push({
              type: 'AUTO_PLACED',
              playerId: p.id,
              reason: 'FORT_FREE_CHOICE',
            });
          }
        }
      }
      markUnplaceablePlayers(state, events);
      if (active.every((p) => p.placedThisRound)) {
        maybeEnterBuild(state, events);
        return;
      }
    } else {
      state.phase = 'NAME';
      state.resourceSource = { kind: 'MAYOR_DECK' };
    }
    events.push({ type: 'PHASE', phase: state.phase, round: state.round });
    return;
  }

  // SOLO
  state.phase = 'NAME';
  state.resourceSource = { kind: 'SOLO_FACE_UP' };
  events.push({ type: 'PHASE', phase: 'NAME', round: state.round });
}

function passMasterBuilder(state: TinyTownsState): void {
  const ordered = state.players.slice().sort((a, b) => a.seat - b.seat);
  if (!ordered.length) {
    state.masterBuilderPlayerId = null;
    return;
  }

  const currentId = state.masterBuilderPlayerId;
  const startIdx = Math.max(
    0,
    ordered.findIndex((p) => p.id === currentId),
  );

  for (let step = 1; step <= ordered.length; step += 1) {
    const candidate = ordered[(startIdx + step) % ordered.length]!;
    if (candidate.completed) continue;
    if (candidate.cannotBeMasterBuilder) {
      const remaining = ordered.filter((p) => !p.completed);
      if (remaining.length > 1) continue;
    }
    // Bank: may still be MB but cannot name banned resources (checked at NAME)
    state.masterBuilderPlayerId = candidate.id;
    state.resourceSource = {
      kind: 'MASTER_BUILDER',
      playerId: candidate.id,
    };
    return;
  }

  state.masterBuilderPlayerId = null;
  state.resourceSource = null;
}
