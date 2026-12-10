import type { PartyLobby, PartyOptions } from './lobby.js';
import type { PartyDeviceView, Stroke } from './startGame.js';

export const ELIAS_PARTY_CODE_HEADER = 'x-tga-elias-party-code';
export const ELIAS_PARTY_ACTION_HEADER = 'x-tga-elias-party-action';
export const ELIAS_PARTY_DEVICE_HEADER = 'x-tga-elias-party-device';

export type PartyClientMessage =
  | { type: 'setName'; name: string }
  | { type: 'setTeam'; teamIndex: 0 | 1 | null }
  | { type: 'setReady'; ready: boolean }
  | { type: 'setOptions'; options: Partial<PartyOptions> }
  | { type: 'leave' }
  | { type: 'start' }
  | { type: 'ready' }
  | { type: 'guessed' }
  | { type: 'skip' }
  | { type: 'forbidden' }
  | { type: 'continue' }
  | { type: 'confirmReview' }
  | { type: 'nextWord' }
  | { type: 'reveal' }
  | { type: 'notGuessed' }
  | { type: 'personPart'; part: 'first' | 'last'; value: boolean }
  | { type: 'endGame' }
  | { type: 'stroke'; points: Stroke }
  | { type: 'clearCanvas' }
  | { type: 'ping' };

export type PartyServerMessage =
  | { type: 'hello'; code: string; deviceId: string }
  | {
      type: 'lobby';
      lobby: {
        code: string;
        hostDeviceId: string;
        seats: PartyLobby['seats'];
      };
      canStart: boolean;
    }
  | {
      type: 'view';
      view: PartyDeviceView;
      hostDeviceId: string;
    }
  | { type: 'error'; errorCode: string; errorMessage: string }
  | { type: 'pong' }
  | { type: 'closed'; reason: string };

export type CreatePartyBody = {
  deviceId: string;
  name: string;
};
