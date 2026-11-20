import { describe, expect, it } from 'vitest';
import {
  MAX_APPLIED_COMMAND_IDS,
  appendTransition,
  rememberCommandId,
  wasCommandApplied,
} from '../../src/infrastructure/cloudflare/room-session.js';

describe('room session idempotency helpers', () => {
  it('tracks applied command ids and caps retention', () => {
    let ids: string[] | undefined;
    expect(wasCommandApplied(ids, 'a')).toBe(false);
    ids = rememberCommandId(ids, 'a');
    expect(wasCommandApplied(ids, 'a')).toBe(true);

    for (let i = 0; i < MAX_APPLIED_COMMAND_IDS + 20; i += 1) {
      ids = rememberCommandId(ids, `id-${i}`);
    }
    expect(ids).toHaveLength(MAX_APPLIED_COMMAND_IDS);
    expect(wasCommandApplied(ids, 'a')).toBe(false);
    expect(wasCommandApplied(ids, `id-${MAX_APPLIED_COMMAND_IDS + 19}`)).toBe(
      true,
    );
  });

  it('appends transition log with cap', () => {
    let log: ReturnType<typeof appendTransition> = [];
    for (let i = 0; i < 100; i += 1) {
      log = appendTransition(log, {
        at: i,
        round: 1,
        phase: 'PLACE',
        playerId: 'p1',
        commandType: 'tt/place',
        commandId: `c-${i}`,
      });
    }
    expect(log).toHaveLength(80);
    expect(log[log.length - 1]?.commandId).toBe('c-99');
  });
});
