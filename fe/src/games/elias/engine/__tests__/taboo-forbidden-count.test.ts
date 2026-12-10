import { describe, expect, it } from "vitest";
import { createSeededRandom } from "../random";
import { toTimedActive, startWith, testPacks } from "./helpers";

describe("tabooForbiddenCount", () => {
  it("stores a random subset of pack forbidden words on the card", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      {
        format: "1v1",
        players: [["A"], ["B"]],
        roundCounts: { TABOO: 1 },
        tabooForbiddenCount: 2,
      },
      packs,
      "taboo-subset",
    );
    expect(game.rounds.map((r) => r.kind)).toEqual(["TABOO"]);
    expect(game.settings.tabooForbiddenCount).toBe(2);

    d = {
      ...d,
      random: createSeededRandom("taboo-subset", game.rngCounter),
      packs,
    };
    game = toTimedActive(game, d, 5_000_000);

    const shown = game.turn?.card?.forbiddenShown;
    expect(shown).toHaveLength(2);
    const packEntry = packs["elias-r2-taboo"]!.entries[0]!;
    expect("forbidden" in packEntry).toBe(true);
    if ("forbidden" in packEntry) {
      for (const word of shown!) {
        expect(packEntry.forbidden).toContain(word);
      }
      expect(new Set(shown!).size).toBe(2);
    }
  });

  it("can show all four words", () => {
    const packs = testPacks();
    let { game, deps: d } = startWith(
      {
        format: "1v1",
        players: [["A"], ["B"]],
        roundCounts: { TABOO: 1 },
        tabooForbiddenCount: 4,
      },
      packs,
      "taboo-all4",
    );
    d = {
      ...d,
      random: createSeededRandom("taboo-all4", game.rngCounter),
      packs,
    };
    game = toTimedActive(game, d, 6_000_000);
    expect(game.turn?.card?.forbiddenShown).toEqual(["a", "b", "c", "d"]);
  });
});
