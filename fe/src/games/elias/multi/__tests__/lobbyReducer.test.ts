import { describe, expect, it } from "vitest";
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from "../code";
import {
  applyMultiLobby,
  canStartMultiLobby,
  createEmptyLobby,
} from "../lobbyReducer";
import { MultiLobbyError } from "../lobbyTypes";

describe("room codes", () => {
  it("generates 6-char codes", () => {
    const code = generateRoomCode(() => 0);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
  });

  it("normalizes input", () => {
    expect(normalizeRoomCode(" ab-12cd ")).toBe("AB12CD");
  });
});

describe("applyMultiLobby", () => {
  it("creates a host seat on team 0", () => {
    const next = applyMultiLobby(createEmptyLobby("dev-a"), {
      type: "create",
      deviceId: "dev-a",
      name: " Ivan ",
      code: "ABCDEF",
    });
    expect(next.phase).toBe("LOBBY");
    expect(next.hostDeviceId).toBe("dev-a");
    expect(next.seats).toEqual([
      { deviceId: "dev-a", name: "Ivan", teamIndex: 0, ready: false },
    ]);
  });

  it("rejects empty names", () => {
    expect(() =>
      applyMultiLobby(createEmptyLobby("dev-a"), {
        type: "create",
        deviceId: "dev-a",
        name: "   ",
        code: "ABCDEF",
      }),
    ).toThrow(MultiLobbyError);
  });

  it("requires both teams ready before start", () => {
    let state = applyMultiLobby(createEmptyLobby("dev-a"), {
      type: "create",
      deviceId: "dev-a",
      name: "A",
      code: "ABCDEF",
    });
    state = applyMultiLobby(state, {
      type: "join",
      deviceId: "dev-b",
      name: "B",
      code: "ABCDEF",
    });
    expect(canStartMultiLobby(state)).toBe(false);

    state = applyMultiLobby(state, {
      type: "setTeam",
      deviceId: "dev-b",
      teamIndex: 1,
    });
    state = applyMultiLobby(state, {
      type: "setReady",
      deviceId: "dev-a",
      ready: true,
    });
    state = applyMultiLobby(state, {
      type: "setReady",
      deviceId: "dev-b",
      ready: true,
    });
    expect(canStartMultiLobby(state)).toBe(true);
  });
});
