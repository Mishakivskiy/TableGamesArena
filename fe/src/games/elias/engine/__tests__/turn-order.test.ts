import { describe, expect, it } from "vitest";
import { buildTurnOrder } from "../turns";
import { buildPlayers } from "../turns";
import { defaultSettings } from "../rules";
import { startWith } from "./helpers";

describe("turn order", () => {
  it("1v1: each player twice, teams alternate", () => {
    const settings = {
      ...defaultSettings(),
      format: "1v1" as const,
      players: [["Anna"], ["Boris"]] as [string[], string[]],
    };
    const { teams } = buildPlayers(settings);
    const order = buildTurnOrder("1v1", teams, 0);
    expect(order.map((o) => o.playerId)).toEqual([
      "t0-s0",
      "t1-s0",
      "t0-s0",
      "t1-s0",
    ]);
    expect(order.map((o) => o.teamIndex)).toEqual([0, 1, 0, 1]);
  });

  it("2v2: each player once, A1 B1 A2 B2", () => {
    const settings = {
      ...defaultSettings(),
      format: "2v2" as const,
      players: [
        ["A1", "A2"],
        ["B1", "B2"],
      ] as [string[], string[]],
    };
    const { teams } = buildPlayers(settings);
    const order = buildTurnOrder("2v2", teams, 0);
    expect(order.map((o) => o.playerId)).toEqual([
      "t0-s0",
      "t1-s0",
      "t0-s1",
      "t1-s1",
    ]);
  });

  it("3v3: six turns alternating", () => {
    const settings = {
      ...defaultSettings(),
      format: "3v3" as const,
      players: [
        ["A1", "A2", "A3"],
        ["B1", "B2", "B3"],
      ] as [string[], string[]],
    };
    const { teams } = buildPlayers(settings);
    const order = buildTurnOrder("3v3", teams, 0);
    expect(order).toHaveLength(6);
    expect(order.map((o) => o.teamIndex)).toEqual([0, 1, 0, 1, 0, 1]);
  });

  it("startTeam B swaps letters", () => {
    const settings = {
      ...defaultSettings(),
      format: "2v2" as const,
      players: [
        ["A1", "A2"],
        ["B1", "B2"],
      ] as [string[], string[]],
    };
    const { teams } = buildPlayers(settings);
    const order = buildTurnOrder("2v2", teams, 1);
    expect(order[0]?.teamIndex).toBe(1);
    expect(order[1]?.teamIndex).toBe(0);
  });

  it("started game builds turnOrder for round 1", () => {
    const { game } = startWith({
      format: "2v2",
      players: [
        ["A1", "A2"],
        ["B1", "B2"],
      ],
    });
    expect(game.phase).toBe("ROUND_INTRO");
    expect(game.turnOrder).toHaveLength(4);
  });
});
