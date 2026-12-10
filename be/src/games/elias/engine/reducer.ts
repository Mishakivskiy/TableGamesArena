import { drawCard, ensureDeck, getEntry } from "./deck";
import { assertValidForStart, createLobbyGame } from "./createGame";
import {
  buildRoundPlan,
  COUNTDOWN_MS,
  enabledRoundsFromCounts,
  hasSharedTurnClock,
  isUnlimitedWords,
  normalizeEnabledRounds,
  normalizeRoundCounts,
  normalizeTabooForbiddenCount,
  TIMER_GRACE_MS,
  UNDO_WINDOW_MS,
} from "./rules";
import {
  appendScoreEvent,
  pointsForOutcome,
  recomputeTeamScores,
  removeScoreEventsForTurn,
  scoreCardResult,
  totals,
} from "./scoring";
import { buildPlayers, buildTurnOrder, currentTurnSlot, scoringTeamIndex } from "./turns";
import type {
  ApplyResult,
  CardOutcome,
  CardResult,
  Command,
  CurrentCard,
  Deps,
  Effect,
  Game,
  GameSnapshot,
  RoundRules,
} from "./types";
import { EngineError } from "./types";

function touch(game: Game, now: number): Game {
  return { ...game, updatedAt: now, rngCounter: game.rngCounter };
}

function withRandom(game: Game, deps: Deps): void {
  // deps.random is caller-owned; sync counter onto game when returning
  void game;
  void deps;
}

function snapshotForUndo(game: Game): GameSnapshot {
  return {
    phase: game.phase,
    turn: game.turn
      ? {
          ...game.turn,
          results: game.turn.results.map((r) => ({ ...r })),
          card: game.turn.card ? { ...game.turn.card } : null,
          undoStack: undefined,
        }
      : null,
    decks: Object.fromEntries(
      Object.entries(game.decks).map(([k, d]) => [
        k,
        { ...d, order: d.order.slice() },
      ]),
    ),
    usedIds: game.usedIds.slice(),
    scoreLog: game.scoreLog.slice(),
    teams: [
      { ...game.teams[0] },
      { ...game.teams[1] },
    ],
    rngCounter: game.rngCounter,
  };
}

function pushUndo(game: Game, now: number): Game {
  if (!game.turn) return game;
  const snap = snapshotForUndo(game);
  const stack = [...(game.turn.undoStack ?? []), snap].slice(-5);
  return {
    ...game,
    turn: { ...game.turn, undoStack: stack, lastActionAt: now },
  };
}

function currentRules(game: Game): RoundRules {
  const r = game.rounds[game.roundIndex];
  if (!r) throw new EngineError("WRONG_PHASE", "No current round");
  return r;
}

function newTurnId(game: Game): string {
  return `turn-${game.roundIndex}-${game.turnIndex}`;
}

function beginHandOff(game: Game, now: number): Game {
  const slot = currentTurnSlot(game);
  if (!slot) throw new EngineError("WRONG_PHASE", "No turn slot");
  return touch(
    {
      ...game,
      phase: "HAND_OFF",
      turn: {
        id: newTurnId(game),
        playerId: slot.playerId,
        teamIndex: slot.teamIndex,
        roundNumber: currentRules(game).number,
        wordIndex: 0,
        card: null,
        results: [],
      },
    },
    now,
  );
}

function prepareRound(game: Game, deps: Deps, now: number): ApplyResult {
  const rules = currentRules(game);
  const turnOrder = buildTurnOrder(
    game.settings.format,
    game.teams,
    game.startTeam,
  );
  let g: Game = {
    ...game,
    turnOrder,
    turnIndex: 0,
    turn: null,
    phase: "ROUND_INTRO",
  };
  const ensured = ensureDeck(g, rules, deps);
  g = ensured.game;
  const effects: Effect[] = [...ensured.effects, { kind: "persist" }];

  const nextRound = g.rounds[g.roundIndex + 1];
  if (nextRound) {
    effects.push({ kind: "needPack", packId: nextRound.packId });
  }

  return { game: touch(g, now), effects };
}

function drawIntoTurn(
  game: Game,
  deps: Deps,
  revealed: boolean,
): { game: Game; effects: Effect[] } {
  const rules = currentRules(game);
  if (!game.turn) throw new EngineError("WRONG_PHASE");
  const drawn = drawCard(game, rules.packId, deps);
  let g = drawn.game;
  const card: CurrentCard =
    rules.special === "PEOPLE_BOTH_PARTS"
      ? {
          entryId: drawn.entryId,
          revealed,
          part: { first: false, last: false },
        }
      : { entryId: drawn.entryId, revealed };

  if (rules.special === "TABOO_FORBIDDEN") {
    const entry = getEntry(deps.packs[rules.packId], drawn.entryId);
    const pool =
      entry && "forbidden" in entry ? entry.forbidden.slice() : [];
    const want = normalizeTabooForbiddenCount(
      g.settings.tabooForbiddenCount,
    );
    const n = Math.min(want, pool.length);
    card.forbiddenShown =
      n >= pool.length ? pool : deps.random.shuffle(pool).slice(0, n);
  }

  g = {
    ...g,
    turn: { ...g.turn!, card },
    rngCounter: deps.random.counter,
  };
  return { game: g, effects: [] };
}

function finishCard(
  game: Game,
  deps: Deps,
  outcome: CardOutcome,
  now: number,
  opts?: { burn?: boolean },
): ApplyResult {
  const rules = currentRules(game);
  if (!game.turn?.card) throw new EngineError("WRONG_PHASE");

  let g = pushUndo(game, now);
  const entryId = g.turn!.card!.entryId;
  const points = pointsForOutcome(rules, outcome);
  const result: CardResult = {
    entryId,
    outcome,
    points,
    at: now,
  };

  const results = [...g.turn!.results, result];
  g = {
    ...g,
    turn: { ...g.turn!, results, card: null, lastActionAt: now },
  };
  g = scoreCardResult(g, rules, result, g.turn!.id, g.turn!.teamIndex);

  const effects: Effect[] = [{ kind: "persist" }];
  if (outcome === "GUESSED") {
    effects.push({ kind: "sound", name: "ok" });
    if (g.settings.vibration) effects.push({ kind: "vibrate", ms: 30 });
  } else if (outcome === "FORBIDDEN" || opts?.burn) {
    effects.push({ kind: "sound", name: "burn" });
    if (g.settings.vibration) effects.push({ kind: "vibrate", ms: [40, 30, 40] });
  } else if (outcome === "SKIPPED") {
    effects.push({ kind: "sound", name: "fail" });
  }

  if (rules.mode === "TIMED_TURN") {
    // Last word after the buzzer: resolve it, then review (do not draw another).
    if (g.turn?.lastWord) {
      g = {
        ...g,
        phase: "TURN_REVIEW",
        turn: {
          ...g.turn!,
          card: null,
          endsAt: undefined,
          pausedRemainingMs: undefined,
          lastWord: true,
        },
      };
      return { game: touch(g, now), effects };
    }
    // Continue with next card while timer runs
    if (g.phase === "TURN_ACTIVE") {
      const next = drawIntoTurn(g, deps, true);
      g = next.game;
      effects.push(...next.effects);
    }
    return { game: touch(g, now), effects };
  }

  // WORD_TIMER rounds: wait for nextWord / review
  if (hasSharedTurnClock(rules) && g.turn?.lastWord) {
    g = {
      ...g,
      phase: "TURN_REVIEW",
      turn: {
        ...g.turn!,
        card: null,
        endsAt: undefined,
        pausedRemainingMs: undefined,
        lastWord: true,
      },
    };
    return { game: touch(g, now), effects };
  }

  // Drawing (shared clock, unlimited words): like R5 — after score land on
  // WORD_HIDDEN so the drawer taps reveal for the next word (clock keeps running).
  if (
    rules.special === "DRAW_CANVAS" &&
    isUnlimitedWords(rules) &&
    hasSharedTurnClock(rules)
  ) {
    return advanceDrawingAfterScore(g, now, effects);
  }

  // R5 (22s × N words): after score, skip WORD_DONE and land on WORD_HIDDEN
  // for the next word — one tap to reveal, not next+double-confirm.
  if (
    rules.mode === "WORD_TIMER" &&
    !hasSharedTurnClock(rules) &&
    !isUnlimitedWords(rules)
  ) {
    return advanceWordTimerAfterScore(g, now, effects);
  }

  g = { ...g, phase: "WORD_DONE" };
  return { game: touch(g, now), effects };
}

/** After scoring an R5-style word: next WORD_HIDDEN or TURN_REVIEW. */
function advanceWordTimerAfterScore(
  game: Game,
  now: number,
  effects: Effect[],
): ApplyResult {
  const rules = currentRules(game);
  const nextIndex = (game.turn?.wordIndex ?? 0) + 1;
  const wordsPerTurn = rules.wordsPerTurn ?? 1;
  if (game.turn?.lastWord || nextIndex >= wordsPerTurn) {
    return {
      game: touch(
        {
          ...game,
          phase: "TURN_REVIEW",
          turn: game.turn
            ? {
                ...game.turn,
                endsAt: undefined,
                pausedRemainingMs: undefined,
                card: null,
              }
            : null,
        },
        now,
      ),
      effects,
    };
  }

  return {
    game: touch(
      {
        ...game,
        phase: "WORD_HIDDEN",
        turn: {
          ...game.turn!,
          wordIndex: nextIndex,
          card: null,
          endsAt: undefined,
        },
      },
      now,
    ),
    effects: [...effects, { kind: "persist" }],
  };
}

/** After scoring a drawing word: WORD_HIDDEN for reveal; shared clock unchanged. */
function advanceDrawingAfterScore(
  game: Game,
  now: number,
  effects: Effect[],
): ApplyResult {
  const clockOver =
    game.turn?.endsAt != null && now + TIMER_GRACE_MS >= game.turn.endsAt;
  if (clockOver || game.turn?.lastWord) {
    return {
      game: touch(
        {
          ...game,
          phase: "TURN_REVIEW",
          turn: game.turn
            ? {
                ...game.turn,
                endsAt: undefined,
                pausedRemainingMs: undefined,
                card: null,
              }
            : null,
        },
        now,
      ),
      effects,
    };
  }

  const nextIndex = (game.turn?.wordIndex ?? 0) + 1;
  return {
    game: touch(
      {
        ...game,
        phase: "WORD_HIDDEN",
        turn: {
          ...game.turn!,
          wordIndex: nextIndex,
          card: null,
          endsAt: game.turn!.endsAt,
        },
      },
      now,
    ),
    effects: [...effects, { kind: "clearCanvas" }, { kind: "persist" }],
  };
}

/**
 * Timed-turn clock finished.
 * - Card on screen → "last word" with no timer (stay TURN_ACTIVE until resolved).
 * - No card → go straight to review.
 * The last word stays in usedIds (not returned to the deck), so the next
 * explainer does not immediately draw the same card.
 */
function endTimedTurn(game: Game, now: number): ApplyResult {
  let g = game;
  const effects: Effect[] = [
    { kind: "sound", name: "buzzer" },
    { kind: "persist" },
  ];
  if (g.settings.vibration) {
    effects.push({ kind: "vibrate", ms: [80, 40, 80] });
  }

  if (g.turn?.card) {
    const rules = currentRules(g);
    // Drawing stays on WORD_ACTIVE so the canvas UI keeps rendering.
    const phase = hasSharedTurnClock(rules) ? "WORD_ACTIVE" : "TURN_ACTIVE";
    g = {
      ...g,
      phase,
      turn: {
        ...g.turn,
        lastWord: true,
        endsAt: undefined,
        pausedRemainingMs: undefined,
      },
    };
    return { game: touch(g, now), effects };
  }

  g = {
    ...g,
    phase: "TURN_REVIEW",
    turn: g.turn
      ? { ...g.turn, endsAt: undefined, pausedRemainingMs: undefined }
      : null,
  };
  return { game: touch(g, now), effects };
}

/** If the clock already expired but lastWord was not set yet, arm it. */
function ensureLastWordIfExpired(game: Game, now: number): Game {
  if (!game.turn || game.turn.lastWord) return game;
  if (game.turn.endsAt == null) return game;
  if (now <= game.turn.endsAt + TIMER_GRACE_MS) return game;
  if (!game.turn.card) return game;
  return {
    ...game,
    turn: {
      ...game.turn,
      lastWord: true,
      endsAt: undefined,
      pausedRemainingMs: undefined,
    },
  };
}

function advanceAfterReview(game: Game, now: number): ApplyResult {
  let g = game;
  const effects: Effect[] = [{ kind: "persist" }];

  // mark turnsPlayed
  if (g.turn) {
    const players = g.players.map((p) =>
      p.id === g.turn!.playerId
        ? { ...p, turnsPlayed: p.turnsPlayed + 1 }
        : p,
    );
    g = { ...g, players, turn: { ...g.turn, undoStack: undefined } };
  }

  const nextIndex = g.turnIndex + 1;
  if (nextIndex < g.turnOrder.length) {
    g = { ...g, turnIndex: nextIndex };
    g = beginHandOff(g, now);
    return { game: g, effects };
  }

  // Round complete
  g = {
    ...g,
    phase: "ROUND_SUMMARY",
    turn: null,
  };
  return { game: touch(g, now), effects };
}

function goToNextRoundOrResult(game: Game, deps: Deps, now: number): ApplyResult {
  const nextRoundIndex = game.roundIndex + 1;
  if (nextRoundIndex < game.rounds.length) {
    const startTeam: 0 | 1 = game.startTeam === 0 ? 1 : 0;
    const g: Game = {
      ...game,
      roundIndex: nextRoundIndex,
      startTeam,
      turnIndex: 0,
      turnOrder: [],
      turn: null,
    };
    return prepareRound(g, deps, now);
  }

  // Ties are fine for a party game — no forced “sudden death” mini-round.
  void deps;
  return {
    game: touch({ ...game, phase: "RESULT", turn: null }, now),
    effects: [{ kind: "persist" }],
  };
}

function beginSuddenDeath(game: Game, deps: Deps, now: number): ApplyResult {
  const rules = game.rounds.find((r) => r.kind === "TWENTY_TWO") ??
    game.rounds[game.rounds.length - 1]!;
  // Ensure R5 pack/deck available
  let g: Game = {
    ...game,
    phase: "SUDDEN_DEATH",
    sudden: {
      attempt: 0,
      results: [],
      teamOrder: [0, 1],
      teamCursor: 0,
      wordActive: false,
    },
    turn: null,
  };
  // Use TWENTY_TWO pack even if drawing disabled removed it from plan — load by id
  const suddenRules: RoundRules = {
    kind: "TWENTY_TWO",
    number: 5,
    packId: "elias-r5-very-hard",
    lang: "uk",
    mode: "WORD_TIMER",
    wordsPerTurn: 1,
    wordSeconds: 22,
    points: { guessed: 1, skipped: 0, notGuessed: 0 },
    canSkip: false,
    hasCountdown: false,
  };
  void rules;
  // Ensure the R5 deck without appending sudden rules onto the party plan
  // (that previously made a 1-round game look like it grew a second round).
  const ensured = ensureDeck(g, suddenRules, deps);
  g = { ...ensured.game, phase: "SUDDEN_DEATH", sudden: g.sudden };

  // Pick next explainer for team 0
  g = startSuddenWord(g, deps, now, 0).game;
  return {
    game: touch(g, now),
    effects: [...ensured.effects, { kind: "persist" }],
  };
}

function nextExplainerForTeam(game: Game, teamIndex: 0 | 1): string {
  const team = game.teams[teamIndex];
  const cursor = team.explainerCursor % team.playerIds.length;
  return team.playerIds[cursor]!;
}

function bumpExplainerCursor(game: Game, teamIndex: 0 | 1): Game {
  const team = game.teams[teamIndex];
  const teams = [...game.teams] as [typeof team, typeof team];
  teams[teamIndex] = {
    ...team,
    explainerCursor: team.explainerCursor + 1,
  };
  return { ...game, teams };
}

function startSuddenWord(
  game: Game,
  deps: Deps,
  now: number,
  teamIndex: 0 | 1,
): ApplyResult {
  const playerId = nextExplainerForTeam(game, teamIndex);
  let g = bumpExplainerCursor(game, teamIndex);
  const drawn = drawCard(g, "elias-r5-very-hard", deps);
  g = drawn.game;
  g = {
    ...g,
    phase: "HAND_OFF",
    turn: {
      id: `sudden-${g.sudden?.attempt ?? 0}-${teamIndex}`,
      playerId,
      teamIndex,
      roundNumber: 5,
      wordIndex: 0,
      card: { entryId: drawn.entryId, revealed: false },
      results: [],
    },
    sudden: g.sudden
      ? { ...g.sudden, teamCursor: teamIndex === g.sudden.teamOrder[0] ? 0 : 1, wordActive: false }
      : undefined,
  };
  // Mark as sudden death hand-off via phase HAND_OFF while sudden is set
  g = { ...g, phase: "HAND_OFF" };
  return { game: touch(g, now), effects: [{ kind: "persist" }] };
}

function resolveSuddenWord(
  game: Game,
  guessed: boolean,
  now: number,
  deps: Deps,
): ApplyResult {
  if (!game.sudden || !game.turn) throw new EngineError("WRONG_PHASE");
  const sudden = game.sudden;
  const turn = game.turn;
  let g = game;
  const teamIndex = turn.teamIndex;
  const attempt = sudden.attempt;
  const results = sudden.results.slice();
  while (results.length <= attempt) {
    results.push([false, false]);
  }
  const row = [...results[attempt]!] as [boolean, boolean];
  row[teamIndex] = guessed;
  results[attempt] = row;

  if (guessed) {
    g = appendScoreEvent(g, {
      roundNumber: 5,
      turnId: turn.id,
      teamIndex: scoringTeamIndex(g, teamIndex),
      delta: 1,
      reason: "SUDDEN_DEATH",
      entryId: turn.card?.entryId,
    });
  }

  const teamOrder = sudden.teamOrder;
  const justPlayed = teamIndex;
  const first = teamOrder[0];
  const second = teamOrder[1];

  g = {
    ...g,
    sudden: { ...sudden, results, wordActive: false },
    turn: null,
  };

  if (justPlayed === first) {
    // Second team's word
    return startSuddenWord(g, deps, now, second);
  }

  // Both teams played this attempt
  const [g0, g1] = results[attempt]!;
  if (g0 !== g1) {
    return {
      game: touch({ ...g, phase: "RESULT", sudden: { ...g.sudden!, results } }, now),
      effects: [{ kind: "persist" }],
    };
  }

  // Tie again — next attempt, swap who goes first
  const nextAttempt = attempt + 1;
  const nextOrder: [0 | 1, 0 | 1] =
    first === 0 ? [1, 0] : [0, 1];
  g = {
    ...g,
    sudden: {
      attempt: nextAttempt,
      results,
      teamOrder: nextOrder,
      teamCursor: 0,
      wordActive: false,
    },
  };
  return startSuddenWord(g, deps, now, nextOrder[0]);
}

function applyCountdownTick(game: Game, now: number, deps: Deps): ApplyResult {
  if (!game.turn?.countdownEndsAt || now < game.turn.countdownEndsAt) {
    return { game, effects: [] };
  }

  const rules = currentRules(game);

  // Drawing: start the shared 111s clock, then wait for "Show word".
  if (hasSharedTurnClock(rules)) {
    const g: Game = {
      ...game,
      phase: "WORD_HIDDEN",
      turn: {
        ...game.turn,
        countdownEndsAt: undefined,
        endsAt: now + (rules.turnSeconds ?? 111) * 1000,
        card: null,
        wordIndex: 0,
      },
    };
    return {
      game: touch(g, now),
      effects: [
        { kind: "sound", name: "countdown" },
        { kind: "persist" },
      ],
    };
  }

  let g: Game = {
    ...game,
    phase: "TURN_ACTIVE",
    turn: {
      ...game.turn,
      countdownEndsAt: undefined,
      endsAt: now + (rules.turnSeconds ?? 60) * 1000,
    },
  };
  const drawn = drawIntoTurn(g, deps, true);
  g = drawn.game;
  const effects: Effect[] = [
    { kind: "sound", name: "countdown" },
    { kind: "persist" },
    ...drawn.effects,
  ];
  return { game: touch(g, now), effects };
}

function applyActiveTimerTick(game: Game, now: number): ApplyResult {
  if (!game.turn?.endsAt) return { game, effects: [] };
  const remaining = game.turn.endsAt - now;
  const effects: Effect[] = [];

  if (remaining <= 10000 && remaining > 9750 && game.settings.sound) {
    effects.push({ kind: "sound", name: "warn10" });
  }

  if (now + TIMER_GRACE_MS < game.turn.endsAt) {
    return { game, effects };
  }

  if (game.phase === "TURN_ACTIVE") {
    return endTimedTurn(game, now);
  }

  return { game, effects };
}

function finishSuddenTimer(game: Game, now: number): ApplyResult {
  // Mark not guessed; stay on word until next handled via resolve
  if (!game.turn) return { game, effects: [{ kind: "sound", name: "buzzer" }] };
  const g: Game = {
    ...game,
    phase: "WORD_DONE",
    turn: { ...game.turn, endsAt: undefined },
  };
  return {
    game: touch(g, now),
    effects: [
      { kind: "sound", name: "buzzer" },
      ...(g.settings.vibration ? [{ kind: "vibrate" as const, ms: 80 }] : []),
      { kind: "persist" },
    ],
  };
}

export function apply(game: Game, cmd: Command, deps: Deps): ApplyResult {
  withRandom(game, deps);
  const now = "now" in cmd && typeof cmd.now === "number" ? cmd.now : deps.now;

  switch (cmd.type) {
    case "configure": {
      if (game.phase !== "LOBBY") throw new EngineError("WRONG_PHASE");
      const settings = { ...game.settings, ...cmd.settings };
      if (cmd.settings.players) settings.players = cmd.settings.players;
      if (cmd.settings.teamNames) settings.teamNames = cmd.settings.teamNames;
      if (cmd.settings.excludeFlags) {
        settings.excludeFlags = cmd.settings.excludeFlags;
      }
      if (cmd.settings.roundCounts) {
        settings.roundCounts = normalizeRoundCounts(
          cmd.settings.roundCounts,
          cmd.settings.enabledRounds ?? settings.enabledRounds,
          cmd.settings.drawingEnabled,
        );
        settings.enabledRounds = enabledRoundsFromCounts(settings.roundCounts);
      } else if (cmd.settings.enabledRounds) {
        settings.enabledRounds = normalizeEnabledRounds(
          cmd.settings.enabledRounds,
          cmd.settings.drawingEnabled,
        );
        settings.roundCounts = normalizeRoundCounts(
          undefined,
          settings.enabledRounds,
          settings.drawingEnabled,
        );
      } else if (cmd.settings.drawingEnabled !== undefined) {
        const nextCounts = { ...normalizeRoundCounts(settings.roundCounts) };
        if (cmd.settings.drawingEnabled === false) {
          nextCounts.DRAWING = 0;
        } else if (nextCounts.DRAWING === 0) {
          nextCounts.DRAWING = 1;
        }
        settings.roundCounts = nextCounts;
        settings.enabledRounds = enabledRoundsFromCounts(nextCounts);
      }
      settings.drawingEnabled = settings.enabledRounds.includes("DRAWING");
      if (cmd.settings.tabooForbiddenCount !== undefined) {
        settings.tabooForbiddenCount = normalizeTabooForbiddenCount(
          cmd.settings.tabooForbiddenCount,
        );
      } else {
        settings.tabooForbiddenCount = normalizeTabooForbiddenCount(
          settings.tabooForbiddenCount,
        );
      }
      const { players, teams } = buildPlayers(settings);
      return {
        game: touch(
          {
            ...game,
            settings,
            players,
            teams,
            rounds: buildRoundPlan(settings),
          },
          now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    case "start": {
      if (game.phase !== "LOBBY" && game.phase !== "GAME_END") {
        // Allow restart from GAME_END via createLobbyGame externally
      }
      assertValidForStart(game.settings);
      const random = deps.random;
      const startTeam = (random.nextInt(2) === 0 ? 0 : 1) as 0 | 1;
      const { players, teams } = buildPlayers(game.settings);
      let g: Game = {
        ...game,
        id: cmd.gameId ?? `elias-${cmd.seed}`,
        seed: cmd.seed,
        rngCounter: random.counter,
        players,
        teams,
        rounds: buildRoundPlan(game.settings),
        roundIndex: 0,
        startTeam,
        turnIndex: 0,
        turnOrder: [],
        turn: null,
        decks: {},
        usedIds: [],
        scoreLog: [],
        packVersions: {},
        sudden: undefined,
        startedAt: cmd.now,
      };
      const prepared = prepareRound(g, { ...deps, random }, cmd.now);
      g = { ...prepared.game, rngCounter: random.counter };
      return { game: g, effects: prepared.effects };
    }

    case "continue": {
      if (game.phase === "ROUND_INTRO") {
        return {
          game: beginHandOff(game, now),
          effects: [{ kind: "persist" }],
        };
      }
      if (game.phase === "ROUND_SUMMARY") {
        return goToNextRoundOrResult(game, deps, now);
      }
      if (game.phase === "RESULT") {
        return {
          game: touch({ ...game, phase: "GAME_END" }, now),
          effects: [{ kind: "persist" }],
        };
      }
      throw new EngineError("WRONG_PHASE");
    }

    case "handOffAck": {
      if (game.phase !== "HAND_OFF") throw new EngineError("WRONG_PHASE");
      return {
        game: touch({ ...game, phase: "TURN_READY" }, now),
        effects: [{ kind: "persist" }],
      };
    }

    case "ready": {
      if (game.phase !== "TURN_READY") throw new EngineError("WRONG_PHASE");
      const rules = currentRules(game);

      // Sudden death uses WORD_HIDDEN flow
      if (game.sudden && game.turn?.card) {
        return {
          game: touch({ ...game, phase: "WORD_HIDDEN" }, cmd.now),
          effects: [{ kind: "persist" }],
        };
      }

      // Drawing with shared clock uses countdown then WORD_HIDDEN.
      if (rules.mode === "WORD_TIMER" && !rules.hasCountdown) {
        return {
          game: touch({ ...game, phase: "WORD_HIDDEN" }, cmd.now),
          effects: [{ kind: "persist" }],
        };
      }

      return {
        game: touch(
          {
            ...game,
            phase: "COUNTDOWN",
            turn: {
              ...game.turn!,
              countdownEndsAt: cmd.now + COUNTDOWN_MS,
            },
          },
          cmd.now,
        ),
        effects: [
          { kind: "sound", name: "countdown" },
          { kind: "persist" },
        ],
      };
    }

    case "tick": {
      if (game.phase === "COUNTDOWN") {
        return applyCountdownTick(game, cmd.now, deps);
      }
      if (game.sudden && game.phase === "WORD_ACTIVE") {
        if (game.turn?.endsAt && cmd.now + TIMER_GRACE_MS >= game.turn.endsAt) {
          return finishSuddenTimer(game, cmd.now);
        }
        return { game, effects: [] };
      }

      // Drawing shared clock while waiting between words / after a result
      if (
        (game.phase === "WORD_HIDDEN" || game.phase === "WORD_DONE") &&
        game.turn?.endsAt != null &&
        !game.turn.lastWord
      ) {
        if (cmd.now + TIMER_GRACE_MS >= game.turn.endsAt) {
          return {
            game: touch(
              {
                ...game,
                phase: "TURN_REVIEW",
                turn: {
                  ...game.turn,
                  endsAt: undefined,
                  pausedRemainingMs: undefined,
                  card: null,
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
        return applyActiveTimerTick(game, cmd.now);
      }

      if (game.phase === "WORD_ACTIVE") {
        if (game.turn?.endsAt && cmd.now + TIMER_GRACE_MS >= game.turn.endsAt) {
          const rules = currentRules(game);
          if (hasSharedTurnClock(rules)) {
            return endTimedTurn(game, cmd.now);
          }
          return finishCard(game, deps, "NOT_GUESSED", cmd.now);
        }
        return applyActiveTimerTick(game, cmd.now);
      }
      if (game.phase === "TURN_ACTIVE") {
        return applyActiveTimerTick(game, cmd.now);
      }
      return { game, effects: [] };
    }

    case "guessed": {
      if (game.sudden && (game.phase === "WORD_ACTIVE" || game.phase === "WORD_DONE")) {
        return resolveSuddenWord(game, true, cmd.now, deps);
      }
      if (game.phase === "WORD_ACTIVE" || game.phase === "WORD_DONE") {
        const g = ensureLastWordIfExpired(game, cmd.now);
        return finishCard(g, deps, "GUESSED", cmd.now);
      }
      if (game.phase !== "TURN_ACTIVE") throw new EngineError("WRONG_PHASE");
      if (!game.turn?.card) throw new EngineError("WRONG_PHASE");
      {
        const rules = currentRules(game);
        if (rules.special === "PEOPLE_BOTH_PARTS") {
          throw new EngineError("NOT_ALLOWED_IN_ROUND", "Use name/surname toggles");
        }
        const g = ensureLastWordIfExpired(game, cmd.now);
        return finishCard(g, deps, "GUESSED", cmd.now);
      }
    }

    case "skip": {
      if (game.phase !== "TURN_ACTIVE") throw new EngineError("WRONG_PHASE");
      const rules = currentRules(game);
      if (!rules.canSkip) throw new EngineError("NOT_ALLOWED_IN_ROUND");
      if (!game.turn?.card) throw new EngineError("WRONG_PHASE");
      {
        const g = ensureLastWordIfExpired(game, cmd.now);
        return finishCard(g, deps, "SKIPPED", cmd.now);
      }
    }

    case "forbidden": {
      if (game.phase !== "TURN_ACTIVE") throw new EngineError("WRONG_PHASE");
      const rules = currentRules(game);
      if (rules.special !== "TABOO_FORBIDDEN") {
        throw new EngineError("NOT_ALLOWED_IN_ROUND");
      }
      if (!game.turn?.card) throw new EngineError("WRONG_PHASE");
      {
        const g = ensureLastWordIfExpired(game, cmd.now);
        return finishCard(g, deps, "FORBIDDEN", cmd.now, { burn: true });
      }
    }

    case "personPart": {
      if (game.phase !== "TURN_ACTIVE") throw new EngineError("WRONG_PHASE");
      const rules = currentRules(game);
      if (rules.special !== "PEOPLE_BOTH_PARTS") {
        throw new EngineError("NOT_ALLOWED_IN_ROUND");
      }
      if (!game.turn?.card) throw new EngineError("WRONG_PHASE");
      let g = pushUndo(ensureLastWordIfExpired(game, cmd.now), cmd.now);
      const part = {
        first: g.turn!.card!.part?.first ?? false,
        last: g.turn!.card!.part?.last ?? false,
      };
      if (cmd.part === "first") part.first = cmd.value;
      else part.last = cmd.value;
      g = {
        ...g,
        turn: {
          ...g.turn!,
          card: { ...g.turn!.card!, part },
        },
      };
      if (part.first && part.last) {
        return finishCard(g, deps, "GUESSED", cmd.now);
      }
      return { game: touch(g, cmd.now), effects: [{ kind: "persist" }] };
    }

    case "reveal": {
      if (game.phase !== "WORD_HIDDEN") throw new EngineError("WRONG_PHASE");
      const rules = game.sudden
        ? ({
            kind: "TWENTY_TWO",
            wordSeconds: 22,
            special: undefined,
          } as RoundRules)
        : currentRules(game);

      let g = game;
      // Drawing / 22s: draw card on first reveal of the word slot if needed
      if (!g.turn?.card) {
        const drawn = drawIntoTurn(g, deps, false);
        g = drawn.game;
      }

      const shared = !game.sudden && hasSharedTurnClock(rules);
      // Shared drawing clock was armed at countdown end — do not reset it.
      const endsAt = shared
        ? g.turn!.endsAt
        : cmd.now + (rules.wordSeconds ?? 22) * 1000;

      if (shared && (endsAt == null || cmd.now + TIMER_GRACE_MS >= endsAt)) {
        // Clock already over while still on WORD_HIDDEN — nothing to draw.
        return {
          game: touch(
            {
              ...g,
              phase: "TURN_REVIEW",
              turn: {
                ...g.turn!,
                endsAt: undefined,
                card: null,
              },
            },
            cmd.now,
          ),
          effects: [{ kind: "persist" }],
        };
      }

      g = {
        ...g,
        phase: "WORD_ACTIVE",
        turn: {
          ...g.turn!,
          card: g.turn!.card
            ? { ...g.turn!.card, revealed: true }
            : g.turn!.card,
          endsAt,
        },
        sudden: g.sudden ? { ...g.sudden, wordActive: true } : undefined,
      };

      const effects: Effect[] = [{ kind: "persist" }];
      if (rules.special === "DRAW_CANVAS") {
        effects.push({ kind: "clearCanvas" });
      }
      return { game: touch(g, cmd.now), effects };
    }

    case "notGuessed": {
      if (game.phase !== "WORD_ACTIVE" && game.phase !== "WORD_DONE") {
        throw new EngineError("WRONG_PHASE");
      }
      if (game.sudden) {
        return resolveSuddenWord(game, false, cmd.now, deps);
      }
      {
        const g = ensureLastWordIfExpired(game, cmd.now);
        return finishCard(g, deps, "NOT_GUESSED", cmd.now);
      }
    }

    case "nextWord": {
      if (game.phase !== "WORD_DONE") throw new EngineError("WRONG_PHASE");
      if (game.sudden) {
        // sudden death uses guessed/notGuessed to advance
        throw new EngineError("WRONG_PHASE");
      }
      const rules = currentRules(game);
      const shared = hasSharedTurnClock(rules);
      const nextIndex = (game.turn?.wordIndex ?? 0) + 1;
      const clockOver =
        shared &&
        game.turn?.endsAt != null &&
        now + TIMER_GRACE_MS >= game.turn.endsAt;

      if (
        game.turn?.lastWord ||
        clockOver ||
        (!isUnlimitedWords(rules) && nextIndex >= (rules.wordsPerTurn ?? 1))
      ) {
        return {
          game: touch(
            {
              ...game,
              phase: "TURN_REVIEW",
              turn: game.turn
                ? {
                    ...game.turn,
                    endsAt: undefined,
                    pausedRemainingMs: undefined,
                    card: null,
                  }
                : null,
            },
            now,
          ),
          effects: [{ kind: "persist" }],
        };
      }

      return {
        game: touch(
          {
            ...game,
            phase: "WORD_HIDDEN",
            turn: {
              ...game.turn!,
              wordIndex: nextIndex,
              card: null,
              // Keep the shared drawing clock running across words.
              endsAt: shared ? game.turn!.endsAt : undefined,
            },
          },
          now,
        ),
        effects: [
          { kind: "clearCanvas" },
          { kind: "persist" },
        ],
      };
    }

    case "pause": {
      if (
        game.phase !== "TURN_ACTIVE" &&
        game.phase !== "WORD_ACTIVE" &&
        game.phase !== "WORD_HIDDEN" &&
        game.phase !== "WORD_DONE" &&
        game.phase !== "COUNTDOWN"
      ) {
        return { game, effects: [] };
      }
      if (!game.turn) return { game, effects: [] };
      if (game.phase === "COUNTDOWN") {
        // Restart countdown on resume (A8)
        return {
          game: touch(
            {
              ...game,
              turn: {
                ...game.turn,
                countdownEndsAt: undefined,
                pausedRemainingMs: COUNTDOWN_MS,
              },
            },
            cmd.now,
          ),
          effects: [{ kind: "persist" }],
        };
      }
      if (game.turn.endsAt == null) return { game, effects: [] };
      const remaining = Math.max(0, game.turn.endsAt - cmd.now);
      return {
        game: touch(
          {
            ...game,
            turn: {
              ...game.turn,
              endsAt: undefined,
              pausedRemainingMs: remaining,
            },
          },
          cmd.now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    case "resume": {
      if (!game.turn?.pausedRemainingMs && game.turn?.pausedRemainingMs !== 0) {
        return { game, effects: [] };
      }
      const remaining = game.turn.pausedRemainingMs ?? 0;
      if (game.phase === "COUNTDOWN" || game.phase === "TURN_READY") {
        return {
          game: touch(
            {
              ...game,
              phase: "COUNTDOWN",
              turn: {
                ...game.turn,
                pausedRemainingMs: undefined,
                countdownEndsAt: cmd.now + COUNTDOWN_MS,
              },
            },
            cmd.now,
          ),
          effects: [{ kind: "persist" }],
        };
      }
      return {
        game: touch(
          {
            ...game,
            turn: {
              ...game.turn,
              pausedRemainingMs: undefined,
              endsAt: cmd.now + remaining,
            },
          },
          cmd.now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    case "fixResult": {
      if (game.phase !== "TURN_REVIEW") throw new EngineError("WRONG_PHASE");
      if (!game.turn) throw new EngineError("WRONG_PHASE");
      const rules = currentRules(game);
      const results = game.turn.results.slice();
      const prev = results[cmd.index];
      if (!prev) throw new EngineError("WRONG_PHASE", "Bad result index");
      const points = pointsForOutcome(rules, cmd.outcome);
      results[cmd.index] = {
        ...prev,
        outcome: cmd.outcome,
        points,
        manualFix: true,
      };
      let g: Game = {
        ...game,
        turn: { ...game.turn, results },
      };
      g = removeScoreEventsForTurn(g, g.turn!.id);
      for (const r of results) {
        g = scoreCardResult(g, rules, r, g.turn!.id, g.turn!.teamIndex);
      }
      return { game: touch(g, now), effects: [{ kind: "persist" }] };
    }

    case "confirmReview": {
      if (game.phase !== "TURN_REVIEW") throw new EngineError("WRONG_PHASE");
      if (game.sudden) {
        // Should not happen
        throw new EngineError("WRONG_PHASE");
      }
      return advanceAfterReview(game, now);
    }

    case "undo": {
      if (!game.turn?.lastActionAt || !game.turn.undoStack?.length) {
        return { game, effects: [] };
      }
      if (cmd.now - game.turn.lastActionAt > UNDO_WINDOW_MS) {
        return { game, effects: [] };
      }
      const stack = game.turn.undoStack.slice();
      const prev = stack.pop()!;
      const teams = recomputeTeamScores({
        ...game,
        scoreLog: prev.scoreLog,
      });
      return {
        game: touch(
          {
            ...game,
            phase: prev.phase,
            turn: prev.turn
              ? { ...prev.turn, undoStack: stack }
              : null,
            decks: prev.decks,
            usedIds: prev.usedIds,
            scoreLog: prev.scoreLog,
            teams,
            rngCounter: prev.rngCounter,
          },
          cmd.now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    case "swapExplainer": {
      if (game.phase !== "HAND_OFF" || !game.turn) {
        throw new EngineError("WRONG_PHASE");
      }
      const team = game.teams[game.turn.teamIndex];
      const ids = team.playerIds;
      const idx = ids.indexOf(game.turn.playerId);
      const nextId = ids[(idx + 1) % ids.length]!;
      // Also update turnOrder slot
      const turnOrder = game.turnOrder.map((s, i) =>
        i === game.turnIndex
          ? { playerId: nextId, teamIndex: game.turn!.teamIndex }
          : s,
      );
      return {
        game: touch(
          {
            ...game,
            turnOrder,
            turn: { ...game.turn, playerId: nextId },
          },
          now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    case "endGame": {
      return {
        game: touch({ ...game, phase: "GAME_END", turn: null }, now),
        effects: [{ kind: "persist" }],
      };
    }

    case "backToLobby": {
      // Only before any play — otherwise lobby “edit” would wipe a live game.
      if (game.phase !== "ROUND_INTRO") {
        throw new EngineError("WRONG_PHASE");
      }
      if (game.roundIndex !== 0 || game.scoreLog.length > 0 || game.turn) {
        throw new EngineError("NOT_ALLOWED_IN_ROUND");
      }
      return {
        game: touch(
          {
            ...game,
            phase: "LOBBY",
            id: "lobby",
            seed: "",
            rngCounter: 0,
            roundIndex: 0,
            startTeam: 0,
            turnIndex: 0,
            turnOrder: [],
            turn: null,
            decks: {},
            usedIds: [],
            scoreLog: [],
            packVersions: {},
            sudden: undefined,
            rounds: buildRoundPlan(game.settings),
          },
          now,
        ),
        effects: [{ kind: "persist" }],
      };
    }

    default:
      return { game, effects: [] };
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

/** Convenience for tests: lobby → started game with packs. */
export function startGame(
  settings: Parameters<typeof createLobbyGame>[0],
  deps: Deps,
  seed = "test-seed",
): ApplyResult {
  const lobby = createLobbyGame(settings, deps.now);
  return applyAndSyncCounter(
    lobby,
    { type: "start", now: deps.now, seed },
    deps,
  );
}
