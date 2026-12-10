import {
  ALL_ROUND_KINDS,
  DEFAULT_ROUND_REPEAT,
  DEFAULT_TABOO_FORBIDDEN,
  defaultRoundCounts,
  enabledRoundsFromCounts,
  normalizeRoundCounts,
  normalizeTabooForbiddenCount,
} from '../elias/engine/rules.js';
import type { DifficultyShift, RoundKind } from '../elias/engine/types.js';

export type TeamIndex = 0 | 1;

export type PartySeat = {
  deviceId: string;
  name: string;
  teamIndex: TeamIndex | null;
  ready: boolean;
};

/** Host-editable party plan — all round kinds including TURKISH. */
export type PartyOptions = {
  roundCounts: Record<RoundKind, number>;
  difficultyShift: DifficultyShift;
  tabooForbiddenCount: number;
  teamNames: [string, string];
};

export type PartyLobby = {
  code: string;
  hostDeviceId: string;
  seats: PartySeat[];
  createdAt: number;
  options: PartyOptions;
};

export type PartyLobbyErrorCode =
  | 'NAME_REQUIRED'
  | 'CODE_INVALID'
  | 'DEVICE_INVALID'
  | 'ALREADY_IN_ROOM'
  | 'NOT_IN_ROOM'
  | 'TEAM_REQUIRED'
  | 'ROOM_FULL'
  | 'UNKNOWN_SEAT'
  | 'ROOM_EXISTS'
  | 'ROOM_MISSING'
  | 'FORBIDDEN'
  | 'ROUNDS_REQUIRED';

export class PartyLobbyError extends Error {
  constructor(readonly code: PartyLobbyErrorCode) {
    super(code);
    this.name = 'PartyLobbyError';
  }
}

export const MAX_SEATS = 12;

/** Standard multi party: every round (incl. Turkish) × DEFAULT_ROUND_REPEAT. */
export function defaultPartyOptions(): PartyOptions {
  const roundCounts = defaultRoundCounts(ALL_ROUND_KINDS, DEFAULT_ROUND_REPEAT);
  return {
    roundCounts,
    difficultyShift: 0,
    tabooForbiddenCount: DEFAULT_TABOO_FORBIDDEN,
    teamNames: ['Сині', 'Помаранчеві'],
  };
}

export function normalizePartyOptions(
  partial?: Partial<PartyOptions> | null,
): PartyOptions {
  const base = defaultPartyOptions();
  const roundCounts = normalizeRoundCounts(
    partial?.roundCounts ?? base.roundCounts,
  );
  const shift = partial?.difficultyShift;
  const difficultyShift: DifficultyShift =
    shift === -1 || shift === 0 || shift === 1 ? shift : 0;
  const team0 = partial?.teamNames?.[0]?.trim() || base.teamNames[0];
  const team1 = partial?.teamNames?.[1]?.trim() || base.teamNames[1];
  return {
    roundCounts,
    difficultyShift,
    tabooForbiddenCount: normalizeTabooForbiddenCount(
      partial?.tabooForbiddenCount ?? base.tabooForbiddenCount,
    ),
    teamNames: [team0.slice(0, 24), team1.slice(0, 24)],
  };
}

export function partyPlanTotal(options: PartyOptions): number {
  return ALL_ROUND_KINDS.reduce(
    (sum, k) => sum + (options.roundCounts[k] ?? 0),
    0,
  );
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(random: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ALPHABET[Math.floor(random() * ALPHABET.length)]!;
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function isValidDeviceId(deviceId: string): boolean {
  return /^[A-Za-z0-9_-]{8,80}$/.test(deviceId);
}

function cleanName(name: string): string {
  return name.trim().slice(0, 24);
}

function requireName(name: string): string {
  const cleaned = cleanName(name);
  if (!cleaned) throw new PartyLobbyError('NAME_REQUIRED');
  return cleaned;
}

function seatIndex(lobby: PartyLobby, deviceId: string): number {
  return lobby.seats.findIndex((s) => s.deviceId === deviceId);
}

function replaceSeat(
  seats: PartySeat[],
  index: number,
  next: PartySeat,
): PartySeat[] {
  const copy = seats.slice();
  copy[index] = next;
  return copy;
}

export function createPartyLobby(input: {
  code: string;
  deviceId: string;
  name: string;
  now?: number;
}): PartyLobby {
  if (!isValidRoomCode(input.code)) throw new PartyLobbyError('CODE_INVALID');
  if (!isValidDeviceId(input.deviceId)) throw new PartyLobbyError('DEVICE_INVALID');
  const name = requireName(input.name);
  return {
    code: input.code,
    hostDeviceId: input.deviceId,
    createdAt: input.now ?? Date.now(),
    options: defaultPartyOptions(),
    seats: [
      {
        deviceId: input.deviceId,
        name,
        teamIndex: 0,
        ready: false,
      },
    ],
  };
}

export function joinPartyLobby(
  lobby: PartyLobby,
  input: { deviceId: string; name: string },
): PartyLobby {
  if (!isValidDeviceId(input.deviceId)) throw new PartyLobbyError('DEVICE_INVALID');
  const name = requireName(input.name);
  const existing = seatIndex(lobby, input.deviceId);
  if (existing >= 0) {
    // Reconnect: refresh name, keep team/ready.
    const prev = lobby.seats[existing]!;
    return {
      ...lobby,
      seats: replaceSeat(lobby.seats, existing, { ...prev, name }),
    };
  }
  if (lobby.seats.length >= MAX_SEATS) throw new PartyLobbyError('ROOM_FULL');
  return {
    ...lobby,
    seats: [
      ...lobby.seats,
      {
        deviceId: input.deviceId,
        name,
        teamIndex: null,
        ready: false,
      },
    ],
  };
}

export function setPartyName(
  lobby: PartyLobby,
  deviceId: string,
  name: string,
): PartyLobby {
  const idx = seatIndex(lobby, deviceId);
  if (idx < 0) throw new PartyLobbyError('UNKNOWN_SEAT');
  const cleaned = requireName(name);
  const prev = lobby.seats[idx]!;
  return {
    ...lobby,
    seats: replaceSeat(lobby.seats, idx, { ...prev, name: cleaned }),
  };
}

export function setPartyTeam(
  lobby: PartyLobby,
  deviceId: string,
  teamIndex: TeamIndex | null,
): PartyLobby {
  const idx = seatIndex(lobby, deviceId);
  if (idx < 0) throw new PartyLobbyError('UNKNOWN_SEAT');
  const prev = lobby.seats[idx]!;
  if (prev.teamIndex === teamIndex) return lobby;
  return {
    ...lobby,
    seats: replaceSeat(lobby.seats, idx, {
      ...prev,
      teamIndex,
      ready: false,
    }),
  };
}

export function setPartyReady(
  lobby: PartyLobby,
  deviceId: string,
  ready: boolean,
): PartyLobby {
  const idx = seatIndex(lobby, deviceId);
  if (idx < 0) throw new PartyLobbyError('UNKNOWN_SEAT');
  const prev = lobby.seats[idx]!;
  if (ready && prev.teamIndex == null) throw new PartyLobbyError('TEAM_REQUIRED');
  return {
    ...lobby,
    seats: replaceSeat(lobby.seats, idx, { ...prev, ready }),
  };
}

export function leavePartyLobby(
  lobby: PartyLobby,
  deviceId: string,
): PartyLobby | null {
  const remaining = lobby.seats.filter((s) => s.deviceId !== deviceId);
  if (remaining.length === 0) return null;
  const hostDeviceId =
    lobby.hostDeviceId === deviceId
      ? (remaining[0]?.deviceId ?? lobby.hostDeviceId)
      : lobby.hostDeviceId;
  return { ...lobby, seats: remaining, hostDeviceId };
}

/** Host updates party plan; clears ready so everyone re-confirms. */
export function setPartyOptions(
  lobby: PartyLobby,
  hostDeviceId: string,
  partial: Partial<PartyOptions>,
): PartyLobby {
  if (lobby.hostDeviceId !== hostDeviceId) {
    throw new PartyLobbyError('FORBIDDEN');
  }
  const options = normalizePartyOptions({ ...lobby.options, ...partial });
  if (partyPlanTotal(options) < 1) throw new PartyLobbyError('ROUNDS_REQUIRED');
  return {
    ...lobby,
    options,
    seats: lobby.seats.map((s) => ({ ...s, ready: false })),
  };
}

export function canStartPartyLobby(lobby: PartyLobby): boolean {
  if (lobby.seats.length < 2) return false;
  if (partyPlanTotal(lobby.options) < 1) return false;
  const teams = [0, 0] as [number, number];
  for (const seat of lobby.seats) {
    if (seat.teamIndex == null || !seat.ready) return false;
    teams[seat.teamIndex] += 1;
  }
  return teams[0] >= 1 && teams[1] >= 1;
}

/** Public snapshot for clients (no internal bookkeeping). */
export function partySnapshot(lobby: PartyLobby) {
  return {
    code: lobby.code,
    hostDeviceId: lobby.hostDeviceId,
    seats: lobby.seats,
    options: lobby.options,
    enabledRounds: enabledRoundsFromCounts(lobby.options.roundCounts),
    planTotal: partyPlanTotal(lobby.options),
  };
}
