import type { TinyTownsState } from '../../games/tiny-towns/engine/state.js';

/** Cap retained command ids so DO storage stays bounded. */
export const MAX_APPLIED_COMMAND_IDS = 200;

/** Cap phase/command transition log for live debugging of lockstep issues. */
export const MAX_TRANSITION_LOG = 80;

export type TransitionLogEntry = {
  at: number;
  round: number;
  phase: string;
  playerId: string;
  commandType: string;
  commandId: string;
  note?: string;
};

export interface StoredSession {
  state: TinyTownsState;
  /** Recently applied commandIds for idempotent ack (newest last). */
  appliedCommandIds?: string[];
  /** Short audit trail of applied commands / phase edges. */
  transitionLog?: TransitionLogEntry[];
}

export function rememberCommandId(
  ids: string[] | undefined,
  commandId: string,
): string[] {
  const next = [...(ids ?? []), commandId];
  if (next.length <= MAX_APPLIED_COMMAND_IDS) return next;
  return next.slice(next.length - MAX_APPLIED_COMMAND_IDS);
}

export function appendTransition(
  log: TransitionLogEntry[] | undefined,
  entry: TransitionLogEntry,
): TransitionLogEntry[] {
  const next = [...(log ?? []), entry];
  if (next.length <= MAX_TRANSITION_LOG) return next;
  return next.slice(next.length - MAX_TRANSITION_LOG);
}

export function wasCommandApplied(
  ids: string[] | undefined,
  commandId: string,
): boolean {
  return Boolean(ids?.includes(commandId));
}
