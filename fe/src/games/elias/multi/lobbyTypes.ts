export type TeamIndex = 0 | 1;

export type MultiSeat = {
  deviceId: string;
  name: string;
  teamIndex: TeamIndex | null;
  ready: boolean;
};

export type MultiLobbyPhase = "ENTRY" | "LOBBY";

/**
 * Local-authoritative lobby snapshot. Later a Worker/DO relay will own this
 * and push the same shape to every phone; voice stays out-of-band (table / Discord).
 */
export type MultiLobbyState = {
  phase: MultiLobbyPhase;
  code: string | null;
  hostDeviceId: string | null;
  selfDeviceId: string;
  seats: MultiSeat[];
};

export type MultiLobbyCommand =
  | { type: "create"; deviceId: string; name: string; code: string }
  | { type: "join"; deviceId: string; name: string; code: string }
  | { type: "setName"; deviceId: string; name: string }
  | { type: "setTeam"; deviceId: string; teamIndex: TeamIndex | null }
  | { type: "setReady"; deviceId: string; ready: boolean }
  | { type: "leave"; deviceId: string }
  | { type: "reset" };

export type MultiLobbyErrorCode =
  | "NAME_REQUIRED"
  | "CODE_INVALID"
  | "ALREADY_IN_ROOM"
  | "NOT_IN_ROOM"
  | "TEAM_REQUIRED"
  | "ROOM_FULL"
  | "UNKNOWN_SEAT";

export class MultiLobbyError extends Error {
  constructor(readonly code: MultiLobbyErrorCode) {
    super(code);
    this.name = "MultiLobbyError";
  }
}

export const MAX_SEATS = 12;
