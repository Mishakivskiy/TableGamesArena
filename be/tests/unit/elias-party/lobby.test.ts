import { describe, expect, it } from 'vitest';
import {
  canStartPartyLobby,
  createPartyLobby,
  joinPartyLobby,
  leavePartyLobby,
  PartyLobbyError,
  setPartyReady,
  setPartyTeam,
} from '../../../src/games/elias-party/lobby.js';

describe('elias party lobby', () => {
  it('creates host on team 0', () => {
    const lobby = createPartyLobby({
      code: 'ABCDEF',
      deviceId: 'device-aa',
      name: ' Host ',
    });
    expect(lobby.hostDeviceId).toBe('device-aa');
    expect(lobby.seats[0]).toMatchObject({
      name: 'Host',
      teamIndex: 0,
      ready: false,
    });
  });

  it('admits a second seat and starts when both teams ready', () => {
    let lobby = createPartyLobby({
      code: 'ABCDEF',
      deviceId: 'device-aa',
      name: 'A',
    });
    lobby = joinPartyLobby(lobby, { deviceId: 'device-bb', name: 'B' });
    lobby = setPartyTeam(lobby, 'device-bb', 1);
    lobby = setPartyReady(lobby, 'device-aa', true);
    lobby = setPartyReady(lobby, 'device-bb', true);
    expect(canStartPartyLobby(lobby)).toBe(true);
  });

  it('clears room when last seat leaves', () => {
    const lobby = createPartyLobby({
      code: 'ABCDEF',
      deviceId: 'device-aa',
      name: 'A',
    });
    expect(leavePartyLobby(lobby, 'device-aa')).toBeNull();
  });

  it('rejects ready without team', () => {
    let lobby = createPartyLobby({
      code: 'ABCDEF',
      deviceId: 'device-aa',
      name: 'A',
    });
    lobby = joinPartyLobby(lobby, { deviceId: 'device-bb', name: 'B' });
    expect(() => setPartyReady(lobby, 'device-bb', true)).toThrow(
      PartyLobbyError,
    );
  });
});
