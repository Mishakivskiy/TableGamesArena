export type TeamIndex = 0 | 1;

export type PartySeat = {
  deviceId: string;
  name: string;
  teamIndex: TeamIndex | null;
  ready: boolean;
};

export type PartyLobby = {
  code: string;
  hostDeviceId: string;
  seats: PartySeat[];
  createdAt: number;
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
  | 'ROOM_MISSING';

export class PartyLobbyError extends Error {
  constructor(readonly code: PartyLobbyErrorCode) {
    super(code);
    this.name = 'PartyLobbyError';
  }
}

export const MAX_SEATS = 12;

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

export function canStartPartyLobby(lobby: PartyLobby): boolean {
  if (lobby.seats.length < 2) return false;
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
  };
}
