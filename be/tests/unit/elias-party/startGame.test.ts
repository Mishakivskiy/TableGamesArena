import { describe, expect, it } from 'vitest';
import {
  createPartyLobby,
  joinPartyLobby,
  setPartyReady,
  setPartyTeam,
} from '../../../src/games/elias-party/lobby.js';
import {
  applyPartyCommand,
  projectPartyView,
  settingsFromLobby,
  startPartyGame,
} from '../../../src/games/elias-party/startGame.js';
import {
  ALL_ROUND_KINDS,
  COUNTDOWN_MS,
} from '../../../src/games/elias/engine/rules.js';

function readyLobby() {
  let lobby = createPartyLobby({
    code: 'TEST01',
    deviceId: 'device-aaa',
    name: 'A',
  });
  lobby = joinPartyLobby(lobby, { deviceId: 'device-bbb', name: 'B' });
  lobby = setPartyTeam(lobby, 'device-bbb', 1);
  lobby = setPartyReady(lobby, 'device-aaa', true);
  lobby = setPartyReady(lobby, 'device-bbb', true);
  return lobby;
}

describe('startPartyGame', () => {
  it('includes all seven rounds by default', () => {
    const settings = settingsFromLobby(readyLobby());
    for (const kind of ALL_ROUND_KINDS) {
      expect(settings.roundCounts[kind]).toBeGreaterThan(0);
    }
    expect(settings.enabledRounds).toEqual(ALL_ROUND_KINDS);
  });

  it('starts on TURN_READY with device ids as players', () => {
    const session = startPartyGame(readyLobby(), 1_000_000);
    expect(session.game.phase).toBe('TURN_READY');
    expect(session.game.players.map((p) => p.id).sort()).toEqual([
      'device-aaa',
      'device-bbb',
    ]);
    const explainerId = session.game.turn?.playerId;
    expect(explainerId).toBeTruthy();
    const view = projectPartyView(session, explainerId!, 1_000_000);
    expect(view.phase).toBe('TURN_READY');
    expect(view.codeRole).toBe('explainer');
    expect(view.canReady).toBe(true);
    expect(view.explainerDeviceId).toBe(explainerId);
  });

  it('hides the word from the opponent after countdown', () => {
    let session = startPartyGame(readyLobby(), 1_000_000);
    const explainerId = session.game.turn!.playerId;
    const otherId =
      explainerId === 'device-aaa' ? 'device-bbb' : 'device-aaa';
    session = applyPartyCommand(session, { type: 'ready', now: 1_000_000 });
    expect(session.game.phase).toBe('COUNTDOWN');
    session = applyPartyCommand(session, {
      type: 'tick',
      now: 1_000_000 + COUNTDOWN_MS + 50,
    });
    expect(session.game.phase).toBe('TURN_ACTIVE');
    expect(session.game.turn?.card?.entryId).toBeTruthy();

    const now = 1_000_000 + COUNTDOWN_MS + 50;
    const explainer = projectPartyView(session, explainerId, now);
    const opponent = projectPartyView(session, otherId, now);
    expect(explainer.card?.text).toBeTruthy();
    expect(explainer.card?.text).not.toBe('•••');
    expect(opponent.card).toBeNull();
    expect(explainer.canAct).toBe(true);
    expect(opponent.canAct).toBe(false);
  });
});
