import {
  drawCard,
  removeFromPool,
  type PoolItem,
} from "./deck";
import {
  assertValidForStart,
  buildSeats,
  buildTurnOrder,
  COUNTDOWN_MS,
  createLobbyGame,
  FLASH_MS,
  touch,
} from "./createGame";
import type {
  ApplyResult,
  CardOutcome,
  Command,
  Deps,
  Effect,
  Game,
  Turn,
  TurnCardResult,
} from "./types";
import { EngineError } from "./types";

function currentSeat(game: Game) {
  const idx = game.turnOrder[game.turnIndex];
  if (idx == null) return null;
  return { seatIndex: idx, seat: game.seats[idx]! };
}

function beginTurn(game: Game, now: number): Game {
  const cur = currentSeat(game);
  if (!cur) {
    return touch({ ...game, phase: "RESULT", turn: null }, now);
  }
  const turn: Turn = {
    id: `turn-${game.turnIndex}-${now}`,
    seatIndex: cur.seatIndex,
    teamIndex: cur.seat.teamIndex,
    endsAt: 0,
    card: null,
    packId: null,
    packName: null,
    results: [],
  };
  return touch(
    {
      ...game,
      phase: "HAND_OFF",
      turn,
      deckReshuffled: false,
    },
    now,
  );
}

function packVersionOf(deps: Deps, packId: string): string {
  return deps.pool.find((p) => p.packId === packId)?.packVersion ?? "1.0.0";
}

function drawNext(
  game: Game,
  deps: Deps,
): { game: Game; effects: Effect[]; item: PoolItem | null } {
  const effects: Effect[] = [];
  let deck = game.deck;

  if (deck.length === 0) {
    deck = deps.pool.map((p) => ({
      packId: p.packId,
      packName: p.packName,
      card: p.card,
    }));
    effects.push({ kind: "deckReshuffled" });
  }

  const versions = new Map<string, string>();
  for (const p of deps.pool) {
    if (!versions.has(p.packId)) versions.set(p.packId, p.packVersion);
  }
  const deckAsPool: PoolItem[] = deck.map((d) => ({
    packId: d.packId,
    packName: d.packName,
    packVersion: versions.get(d.packId) ?? "1.0.0",
    card: d.card,
  }));

  const item = drawCard(deckAsPool, game.settings.difficulty, deps.random);
  if (!item) {
    return { game, effects, item: null };
  }

  const nextDeck = removeFromPool(deckAsPool, item.packId, item.card.id).map(
    (p) => ({
      packId: p.packId,
      packName: p.packName,
      card: p.card,
    }),
  );

  const g: Game = {
    ...game,
    deck: nextDeck,
    rngCounter: deps.random.counter,
    deckReshuffled: effects.some((e) => e.kind === "deckReshuffled"),
    turn: game.turn
      ? {
          ...game.turn,
          card: item.card,
          packId: item.packId,
          packName: item.packName,
          flash: undefined,
        }
      : null,
  };
  effects.push({
    kind: "markUsed",
    packId: item.packId,
    packVersion: item.packVersion,
    entryId: item.card.id,
  });
  return { game: g, effects, item };
}

/** Add `delta` to the current guesser's seat score and, in team mode, their team. */
function addTurnScore(game: Game, delta: number): Game {
  const turn = game.turn;
  if (!turn || delta === 0) return game;
  const scores = game.scores.map((s, i) =>
    i === turn.seatIndex ? s + delta : s,
  );
  const ti = turn.teamIndex;
  const teams =
    game.teams && ti != null
      ? (game.teams.map((t, i) =>
          i === ti ? { ...t, score: t.score + delta } : t,
        ) as [typeof game.teams[0], typeof game.teams[1]])
      : game.teams;
  return { ...game, scores, teams };
}

function outcomePoints(outcome: CardOutcome): number {
  return outcome === "GUESSED" ? 1 : 0;
}

type DeckCard = Game["deck"][number];

/** Put an unguessed card back into the live deck and the unused history. */
function returnCard(
  game: Game,
  deps: Deps,
  item: DeckCard,
): { game: Game; effect: Effect } {
  return {
    game: { ...game, deck: [...game.deck, item] },
    effect: {
      kind: "returnToDeck",
      packId: item.packId,
      packVersion: packVersionOf(deps, item.packId),
      entryId: item.card.id,
    },
  };
}

/** Take a card out of the live deck once it counts as guessed. */
function withdrawCard(
  game: Game,
  deps: Deps,
  packId: string,
  entryId: string,
): { game: Game; effect: Effect } {
  return {
    game: {
      ...game,
      deck: game.deck.filter(
        (d) => !(d.packId === packId && d.card.id === entryId),
      ),
    },
    effect: {
      kind: "markUsed",
      packId,
      packVersion: packVersionOf(deps, packId),
      entryId,
    },
  };
}

function applyCard(
  game: Game,
  deps: Deps,
  outcome: CardOutcome,
  now: number,
): ApplyResult {
  if (game.phase !== "ACTIVE" && game.phase !== "FLASH") {
    throw new EngineError("WRONG_PHASE");
  }
  if (!game.turn?.card || !game.turn.packId) {
    throw new EngineError("WRONG_PHASE");
  }

  const result: TurnCardResult = {
    entryId: game.turn.card.id,
    text: game.turn.card.text,
    packId: game.turn.packId,
    packName: game.turn.packName ?? "",
    hint: game.turn.card.hint,
    outcome,
  };

  let g: Game = {
    ...game,
    turn: {
      ...game.turn,
      results: [...game.turn.results, result],
      card: null,
      flash: { outcome, until: now + FLASH_MS },
    },
    phase: "FLASH",
  };
  g = addTurnScore(g, outcomePoints(outcome));

  const effects: Effect[] = [
    {
      kind: "sound",
      name: outcome === "GUESSED" ? "ok" : "skip",
    },
    { kind: "persist" },
  ];
  if (g.settings.vibration) {
    effects.push({
      kind: "vibrate",
      ms: outcome === "GUESSED" ? 40 : [30, 40, 30],
    });
  }

  if (outcome === "SKIPPED") {
    const returned = returnCard(g, deps, {
      packId: result.packId,
      packName: result.packName,
      card: game.turn.card,
    });
    g = returned.game;
    effects.push(returned.effect);
  }

  // Last word (timer already up): no more cards — go to review after the flash.
  if (game.turn.lastWord) {
    g = {
      ...g,
      turn: g.turn
        ? { ...g.turn, lastWord: true }
        : null,
    };
  }

  return { game: touch(g, now), effects };
}

function endTurnToReview(game: Game, deps: Deps, now: number): ApplyResult {
  const effects: Effect[] = [
    { kind: "sound", name: "buzzer" },
    ...(game.settings.vibration
      ? [{ kind: "vibrate" as const, ms: [80, 40, 80] }]
      : []),
    { kind: "persist" },
  ];

  // The card on screen when time ran out was never answered.
  let g = game;
  const turn = game.turn;
  if (turn?.card && turn.packId) {
    const returned = returnCard(g, deps, {
      packId: turn.packId,
      packName: turn.packName ?? "",
      card: turn.card,
    });
    g = returned.game;
    effects.push(returned.effect);
  }

  return {
    game: touch(
      {
        ...g,
        phase: "TURN_REVIEW",
        turn: turn
          ? { ...turn, card: null, flash: undefined, endsAt: now }
          : null,
      },
      now,
    ),
    effects,
  };
}

function advanceAfterReview(game: Game, now: number): ApplyResult {
  const nextIndex = game.turnIndex + 1;
  if (nextIndex >= game.turnOrder.length) {
    return {
      game: touch({ ...game, phase: "RESULT", turn: null, turnIndex: nextIndex }, now),
      effects: [{ kind: "persist" }],
    };
  }
  const g = beginTurn(
    { ...game, turnIndex: nextIndex },
    now,
  );
  return { game: g, effects: [{ kind: "persist" }] };
}

export function apply(game: Game, cmd: Command, deps: Deps): ApplyResult {
  const now = "now" in cmd && typeof cmd.now === "number" ? cmd.now : deps.now;

  switch (cmd.type) {
    case "start": {
      assertValidForStart(game.settings);
      const { seats, teams } = buildSeats(game.settings);
      const startTeam = (deps.random.nextInt(2) === 0 ? 0 : 1) as 0 | 1;
      const turnOrder = buildTurnOrder(
        seats,
        teams,
        game.settings.turnsPerSide,
        startTeam,
      );
      const deck = deps.pool.map((p) => ({
        packId: p.packId,
        packName: p.packName,
        card: p.card,
      }));
      let g: Game = {
        ...game,
        id: cmd.gameId ?? `whoami-${cmd.seed}`,
        seed: cmd.seed,
        rngCounter: deps.random.counter,
        seats,
        scores: seats.map(() => 0),
        teams,
        turnOrder,
        turnIndex: 0,
        turnsTotal: turnOrder.length,
        deck,
        deckReshuffled: false,
        startedAt: cmd.now,
      };
      g = beginTurn(g, cmd.now);
      return { game: g, effects: [{ kind: "persist" }] };
    }

    case "handOffAck": {
      if (game.phase !== "HAND_OFF") throw new EngineError("WRONG_PHASE");
      return {
        game: touch({ ...game, phase: "FOREHEAD" }, now),
        effects: [{ kind: "persist" }],
      };
    }

    case "foreheadAck": {
      if (game.phase !== "FOREHEAD") throw new EngineError("WRONG_PHASE");
      return {
        game: touch(
          {
            ...game,
            phase: "COUNTDOWN",
            turn: game.turn
              ? {
                  ...game.turn,
                  countdownEndsAt: now + COUNTDOWN_MS,
                }
              : null,
          },
          now,
        ),
        effects: [
          { kind: "sound", name: "countdown" },
          { kind: "persist" },
        ],
      };
    }

    case "ready": {
      // Alias: forehead → countdown if UI skips
      if (game.phase === "FOREHEAD") {
        return apply(game, { type: "foreheadAck" }, { ...deps, now: cmd.now });
      }
      throw new EngineError("WRONG_PHASE");
    }

    case "tick": {
      if (game.phase === "COUNTDOWN" && game.turn?.countdownEndsAt != null) {
        if (cmd.now < game.turn.countdownEndsAt) {
          return { game, effects: [] };
        }
        const drawn = drawNext(
          {
            ...game,
            turn: {
              ...game.turn,
              endsAt: cmd.now + game.settings.turnSeconds * 1000,
              countdownEndsAt: undefined,
            },
            phase: "ACTIVE",
          },
          deps,
        );
        if (!drawn.item) throw new EngineError("DECK_EMPTY");
        return {
          game: touch(drawn.game, cmd.now),
          effects: [...drawn.effects, { kind: "persist" }],
        };
      }

      if (game.phase === "FLASH" && game.turn?.flash) {
        if (cmd.now < game.turn.flash.until) return { game, effects: [] };
        // After flash: last word / time over → review; else draw next.
        if (game.turn.lastWord || cmd.now >= game.turn.endsAt) {
          return endTurnToReview(
            { ...game, turn: { ...game.turn, flash: undefined } },
            deps,
            cmd.now,
          );
        }
        const drawn = drawNext(
          {
            ...game,
            phase: "ACTIVE",
            turn: { ...game.turn, flash: undefined },
          },
          deps,
        );
        if (!drawn.item) {
          return endTurnToReview(drawn.game, deps, cmd.now);
        }
        return {
          game: touch(drawn.game, cmd.now),
          effects: [...drawn.effects, { kind: "persist" }],
        };
      }

      if (game.phase === "ACTIVE" && game.turn?.lastWord) {
        return { game, effects: [] };
      }

      if (game.phase === "ACTIVE" && game.turn?.endsAt != null) {
        if (cmd.now >= game.turn.endsAt) {
          // Card on screen → last word (keep guessing); otherwise end the turn.
          if (game.turn.card) {
            return {
              game: touch(
                {
                  ...game,
                  turn: {
                    ...game.turn,
                    lastWord: true,
                    endsAt: cmd.now,
                  },
                },
                cmd.now,
              ),
              effects: [
                { kind: "sound", name: "buzzer" },
                ...(game.settings.vibration
                  ? [{ kind: "vibrate" as const, ms: [80, 40, 80] }]
                  : []),
                { kind: "persist" },
              ],
            };
          }
          return endTurnToReview(game, deps, cmd.now);
        }
        return { game, effects: [] };
      }

      return { game, effects: [] };
    }

    case "guessed": {
      return applyCard(game, deps, "GUESSED", cmd.now);
    }

    case "skipped": {
      return applyCard(game, deps, "SKIPPED", cmd.now);
    }

    case "fixResult": {
      if (game.phase !== "TURN_REVIEW" || !game.turn) {
        throw new EngineError("WRONG_PHASE");
      }
      const results = game.turn.results.slice();
      const row = results[cmd.index];
      if (!row) throw new EngineError("STALE_STATE");
      const prev = row.outcome;
      if (prev === cmd.outcome) return { game, effects: [] };

      results[cmd.index] = { ...row, outcome: cmd.outcome };
      let g = addTurnScore(
        { ...game, turn: { ...game.turn, results } },
        outcomePoints(cmd.outcome) - outcomePoints(prev),
      );

      const effects: Effect[] = [{ kind: "persist" }];
      if (cmd.outcome === "GUESSED") {
        const withdrawn = withdrawCard(g, deps, row.packId, row.entryId);
        g = withdrawn.game;
        effects.push(withdrawn.effect);
      } else {
        const source = deps.pool.find(
          (p) => p.packId === row.packId && p.card.id === row.entryId,
        );
        if (source) {
          const returned = returnCard(g, deps, {
            packId: row.packId,
            packName: row.packName,
            card: source.card,
          });
          g = returned.game;
          effects.push(returned.effect);
        }
      }
      return { game: touch(g, now), effects };
    }

    case "confirmReview": {
      if (game.phase !== "TURN_REVIEW") throw new EngineError("WRONG_PHASE");
      return advanceAfterReview(game, now);
    }

    case "endGame": {
      return {
        game: touch({ ...game, phase: "GAME_END", turn: null }, now),
        effects: [{ kind: "persist" }],
      };
    }

    case "backToLobby": {
      if (
        game.phase !== "HAND_OFF" &&
        game.phase !== "FOREHEAD" &&
        game.phase !== "COUNTDOWN" &&
        game.phase !== "RESULT" &&
        game.phase !== "GAME_END"
      ) {
        throw new EngineError("WRONG_PHASE");
      }
      return {
        game: createLobbyGame(game.settings, now),
        effects: [{ kind: "persist" }],
      };
    }

    default:
      throw new EngineError("WRONG_PHASE");
  }
}

export function applyAndSyncCounter(
  game: Game,
  cmd: Command,
  deps: Deps,
): ApplyResult {
  const result = apply(game, cmd, deps);
  return {
    ...result,
    game: { ...result.game, rngCounter: deps.random.counter },
  };
}