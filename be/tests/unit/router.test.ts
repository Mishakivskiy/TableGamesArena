import { describe, expect, it } from 'vitest';
import type { Env } from '../../src/infrastructure/cloudflare/env';
import { handleRequest } from '../../src/infrastructure/cloudflare/router';
import { handleRoomMessage } from '../../src/realtime/websocket/messages';

const env = {} as Env;
const get = (path: string, headers: Record<string, string> = {}) =>
  handleRequest(new Request(`http://localhost:8787${path}`, { headers }), env);

describe('worker routes', () => {
  it('GET /health', async () => {
    const res = await get('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: 'tablegamesarena-api' });
  });

  it('GET /games lists tiny-towns', async () => {
    const body = (await (await get('/games')).json()) as { games: Array<Record<string, unknown>> };
    expect(body.games).toContainEqual(
      expect.objectContaining({ id: 'tiny-towns', minPlayers: 1, maxPlayers: 6 }),
    );
  });

  it('CORS allows localhost:3000 only', async () => {
    const ok = await get('/health', { origin: 'http://localhost:3000' });
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
    const bad = await get('/health', { origin: 'https://evil.example' });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('answers preflight', async () => {
    const res = await handleRequest(
      new Request('http://localhost:8787/games', {
        method: 'OPTIONS',
        headers: { origin: 'http://localhost:3000' },
      }),
      env,
    );
    expect(res.status).toBe(204);
  });

  it('ws route requires upgrade, valid uuid, identity and allowed origin', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect((await get(`/rooms/${id}/ws`)).status).toBe(426);
    expect((await get('/rooms/nope/ws', { upgrade: 'websocket' })).status).toBe(400);
    expect(
      (
        await get(`/rooms/${id}/ws`, {
          upgrade: 'websocket',
          origin: 'http://localhost:3000',
        })
      ).status,
    ).toBe(400); // missing access_token / playerId
    const res = await get(`/rooms/${id}/ws`, {
      upgrade: 'websocket',
      origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
  });

  it('unknown route is 404', async () => {
    expect((await get('/nope')).status).toBe(404);
  });
});

describe('handleRoomMessage', () => {
  const envelope = {
    roomId: '11111111-1111-4111-8111-111111111111',
    gameId: 'tiny-towns',
    playerId: '22222222-2222-4222-8222-222222222222',
    commandId: '33333333-3333-4333-8333-333333333333',
    type: 'tt/place',
    payload: {},
  };

  it('acks a valid envelope', () => {
    const r = handleRoomMessage(JSON.stringify(envelope));
    expect(r).toMatchObject({ ok: true, type: 'ack', commandId: envelope.commandId });
  });
  it('rejects bad JSON and bad envelopes', () => {
    expect(handleRoomMessage('{')).toMatchObject({ ok: false, errorCode: 'INVALID_JSON' });
    expect(handleRoomMessage('{"type":"x"}')).toMatchObject({ ok: false, errorCode: 'INVALID_ENVELOPE' });
  });
});
