import {
  MAX_SEATS,
  MultiLobbyError,
  type MultiLobbyCommand,
  type MultiLobbyState,
  type MultiSeat,
} from "./lobbyTypes";

export function createEmptyLobby(selfDeviceId: string): MultiLobbyState {
  return {
    phase: "ENTRY",
    code: null,
    hostDeviceId: null,
    selfDeviceId,
    seats: [],
  };
}

function cleanName(name: string): string {
  return name.trim().slice(0, 24);
}

function requireName(name: string): string {
  const cleaned = cleanName(name);
  if (!cleaned) throw new MultiLobbyError("NAME_REQUIRED");
  return cleaned;
}

function seatIndex(state: MultiLobbyState, deviceId: string): number {
  return state.seats.findIndex((s) => s.deviceId === deviceId);
}

function replaceSeat(
  seats: MultiSeat[],
  index: number,
  next: MultiSeat,
): MultiSeat[] {
  const copy = seats.slice();
  copy[index] = next;
  return copy;
}

/**
 * Pure lobby transitions. Same reducer will later run on a relay; FE uses it
 * locally until sync lands (join on another phone needs the Worker).
 */
export function applyMultiLobby(
  state: MultiLobbyState,
  cmd: MultiLobbyCommand,
): MultiLobbyState {
  switch (cmd.type) {
    case "reset":
      return createEmptyLobby(state.selfDeviceId);

    case "create": {
      if (state.phase !== "ENTRY") throw new MultiLobbyError("ALREADY_IN_ROOM");
      const name = requireName(cmd.name);
      const seat: MultiSeat = {
        deviceId: cmd.deviceId,
        name,
        teamIndex: 0,
        ready: false,
      };
      return {
        phase: "LOBBY",
        code: cmd.code,
        hostDeviceId: cmd.deviceId,
        selfDeviceId: state.selfDeviceId,
        seats: [seat],
      };
    }

    case "join": {
      const name = requireName(cmd.name);
      if (seatIndex(state, cmd.deviceId) >= 0) {
        throw new MultiLobbyError("ALREADY_IN_ROOM");
      }
      if (state.seats.length >= MAX_SEATS) throw new MultiLobbyError("ROOM_FULL");
      const seat: MultiSeat = {
        deviceId: cmd.deviceId,
        name,
        teamIndex: null,
        ready: false,
      };
      // Host already in LOBBY admits a seat; a guest may also bootstrap LOBBY
      // locally before the relay snapshot arrives.
      return {
        phase: "LOBBY",
        code: state.code ?? cmd.code,
        hostDeviceId: state.hostDeviceId,
        selfDeviceId: state.selfDeviceId,
        seats: [...state.seats, seat],
      };
    }

    case "setName": {
      const idx = seatIndex(state, cmd.deviceId);
      if (idx < 0) throw new MultiLobbyError("UNKNOWN_SEAT");
      const name = requireName(cmd.name);
      const prev = state.seats[idx]!;
      return {
        ...state,
        seats: replaceSeat(state.seats, idx, { ...prev, name }),
      };
    }

    case "setTeam": {
      const idx = seatIndex(state, cmd.deviceId);
      if (idx < 0) throw new MultiLobbyError("UNKNOWN_SEAT");
      const prev = state.seats[idx]!;
      if (prev.teamIndex === cmd.teamIndex) return state;
      return {
        ...state,
        seats: replaceSeat(state.seats, idx, {
          ...prev,
          teamIndex: cmd.teamIndex,
          ready: false,
        }),
      };
    }

    case "setReady": {
      const idx = seatIndex(state, cmd.deviceId);
      if (idx < 0) throw new MultiLobbyError("UNKNOWN_SEAT");
      const prev = state.seats[idx]!;
      if (cmd.ready && prev.teamIndex == null) {
        throw new MultiLobbyError("TEAM_REQUIRED");
      }
      return {
        ...state,
        seats: replaceSeat(state.seats, idx, {
          ...prev,
          ready: cmd.ready,
        }),
      };
    }

    case "leave": {
      if (state.phase !== "LOBBY") return createEmptyLobby(state.selfDeviceId);
      const remaining = state.seats.filter((s) => s.deviceId !== cmd.deviceId);
      if (remaining.length === 0 || cmd.deviceId === state.selfDeviceId) {
        return createEmptyLobby(state.selfDeviceId);
      }
      const hostDeviceId =
        state.hostDeviceId === cmd.deviceId
          ? (remaining[0]?.deviceId ?? null)
          : state.hostDeviceId;
      return { ...state, seats: remaining, hostDeviceId };
    }

    default: {
      const _exhaustive: never = cmd;
      return _exhaustive;
    }
  }
}

export function canStartMultiLobby(state: MultiLobbyState): boolean {
  if (state.phase !== "LOBBY") return false;
  if (state.seats.length < 2) return false;
  const teams = [0, 0] as [number, number];
  for (const seat of state.seats) {
    if (seat.teamIndex == null || !seat.ready) return false;
    teams[seat.teamIndex] += 1;
  }
  return teams[0] >= 1 && teams[1] >= 1;
}
