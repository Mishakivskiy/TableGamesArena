"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useT } from "@/shared/i18n";
import {
  EngineError,
  hasSharedTurnClock,
  selectCanUndo,
  selectCurrentRound,
  selectExplainer,
  type Command,
  type EngineErrorCode,
  type Entry,
  type Game,
  type RoundKind,
  type Settings,
} from "../engine";
import { COUNTDOWN_MS, TIMER_GRACE_MS } from "../engine/rules";
import { getCachedPack, loadPack } from "../packs/loader";
import { useDeadlineTimer } from "../runtime/useDeadlineTimer";
import { useGame } from "../runtime/useGame";
import { useVisibilityPause } from "../runtime/useVisibilityPause";
import { useWakeLock } from "../runtime/useWakeLock";
import { WhoAmIGame } from "@/games/who-am-i/components/WhoAmIGame";
import { GameSelect } from "./GameSelect";
import { HandOff } from "./HandOff";
import {
  nowMs,
  roundI18nPrefix,
  SUDDEN_PACK_ID,
  SUDDEN_WORD_SECONDS,
  teamClass,
  type EliasDispatch,
} from "./helpers";
import { Lobby } from "./Lobby";
import { ModeSelect } from "./ModeSelect";
import { MultiLobby } from "./MultiLobby";
import { Result } from "./Result";
import { RoundIntro } from "./RoundIntro";
import { RoundSummary } from "./RoundSummary";
import { TimedTurn } from "./TimedTurn";
import { TurnReady } from "./TurnReady";
import { TurnReview } from "./TurnReview";
import { WordTurn } from "./WordTurn";

const HUB_KEY = "tga-hub-game";
type HubGame = "select" | "elias-mode" | "elias" | "elias-multi" | "whoami";

function readHub(): HubGame {
  if (typeof window === "undefined") return "select";
  try {
    const v = sessionStorage.getItem(HUB_KEY);
    if (
      v === "elias" ||
      v === "elias-mode" ||
      v === "elias-multi" ||
      v === "whoami"
    ) {
      return v;
    }
  } catch {
    /* private mode */
  }
  return "select";
}

/** The engine plays a warning cue once the turn clock enters the last 10 s. */
const WARN_MS = 10_000;

/** Error codes that are expected from double taps / racing UI and need no message. */
const SILENT_ERRORS: ReadonlySet<EngineErrorCode> = new Set([
  "WRONG_PHASE",
  "NOT_ALLOWED_IN_ROUND",
]);

/**
 * `useDeadlineTimer` calls us every ~100 ms. Every dispatch produces a new
 * `Game` object (and so a re-render + timer re-arm), so only dispatch a tick
 * when the engine actually has something to do: a deadline was reached, or the
 * one-off 10 s warning is due.
 */
function shouldTick(
  game: Game,
  now: number,
  warnedFor: RefObject<string | null>,
): boolean {
  const turn = game.turn;
  if (!turn) return false;

  if (game.phase === "COUNTDOWN") {
    return turn.countdownEndsAt != null && now >= turn.countdownEndsAt;
  }

  if (
    game.phase === "TURN_ACTIVE" ||
    game.phase === "WORD_ACTIVE" ||
    game.phase === "WORD_HIDDEN" ||
    game.phase === "WORD_DONE"
  ) {
    if (turn.endsAt == null) return false;
    if (now + TIMER_GRACE_MS >= turn.endsAt) return true;
    if (game.settings.sound && turn.endsAt - now <= WARN_MS) {
      const key = `${turn.id}:${turn.endsAt}`;
      if (warnedFor.current !== key) {
        warnedFor.current = key;
        return true;
      }
    }
  }
  return false;
}

/** Track whether a pack is in the loader cache; exposes retry on failure. */
function usePackReady(packId: string | null) {
  const [, bump] = useState(0);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cached = packId ? getCachedPack(packId) : undefined;

  useEffect(() => {
    if (!packId || getCachedPack(packId)) return;
    let alive = true;
    loadPack(packId)
      .then(() => {
        if (alive) bump((n) => n + 1);
      })
      .catch(() => {
        if (alive) setFailedId(packId);
      });
    return () => {
      alive = false;
    };
  }, [packId, attempt]);

  return {
    ready: !packId || Boolean(cached),
    failed: packId !== null && failedId === packId && !cached,
    retry: () => {
      setFailedId(null);
      setAttempt((n) => n + 1);
    },
  };
}

export function EliasGame() {
  const t = useT();
  const {
    game,
    packs,
    dispatch: engineDispatch,
    startNew,
    resumeSaved,
    discardSaved,
    pendingResume,
    showPausedOverlay,
    resumeFromPause,
    saveBlocked,
    packError,
    loadingPack,
  } = useGame();

  const [starting, setStarting] = useState(false);
  const [errorCode, setErrorCode] = useState<EngineErrorCode | null>(null);
  const [lobbyRestore, setLobbyRestore] = useState<Settings | null>(null);
  const [hub, setHub] = useState<HubGame>(readHub);
  const endedGame = useRef(false);

  const setHubGame = useCallback((next: HubGame) => {
    setHub(next);
    try {
      if (next === "select") sessionStorage.removeItem(HUB_KEY);
      else sessionStorage.setItem(HUB_KEY, next);
    } catch {
      /* private mode */
    }
  }, []);

  const enterEliasModes = useCallback(
    () => setHubGame("elias-mode"),
    [setHubGame],
  );
  const enterEliasOnePhone = useCallback(
    () => setHubGame("elias"),
    [setHubGame],
  );
  const enterEliasMulti = useCallback(
    () => setHubGame("elias-multi"),
    [setHubGame],
  );
  const enterWhoAmI = useCallback(() => setHubGame("whoami"), [setHubGame]);
  const leaveToHub = useCallback(() => setHubGame("select"), [setHubGame]);

  useEffect(() => {
    if (pendingResume) setHubGame("elias");
  }, [pendingResume, setHubGame]);

  useEffect(() => {
    if (game.phase === "GAME_END") {
      endedGame.current = true;
      return;
    }
    // After a finished Elias game returns to lobby, show the game hub again.
    if (game.phase === "LOBBY" && endedGame.current && hub === "elias") {
      endedGame.current = false;
      leaveToHub();
    }
  }, [game.phase, hub, leaveToHub]);

  const dispatch = useCallback<EliasDispatch>(
    (cmd: Command) => {
      try {
        engineDispatch(cmd);
        setErrorCode(null);
      } catch (err) {
        if (err instanceof EngineError) {
          if (!SILENT_ERRORS.has(err.code)) setErrorCode(err.code);
          return;
        }
        throw err;
      }
    },
    [engineDispatch],
  );

  // --- runtime wiring ------------------------------------------------------
  const gameRef = useRef(game);
  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  const warnedFor = useRef<string | null>(null);
  const onTick = useCallback(
    (now: number) => {
      if (shouldTick(gameRef.current, now, warnedFor)) {
        dispatch({ type: "tick", now });
      }
    },
    [dispatch],
  );
  const remaining = useDeadlineTimer(game, onTick, game.phase !== "LOBBY");

  useWakeLock(game.phase !== "LOBBY" && game.phase !== "GAME_END");

  const pauseFns = useMemo(
    () => ({
      pause: (now: number) => dispatch({ type: "pause", now }),
    }),
    [dispatch],
  );
  useVisibilityPause(game, pauseFns);

  // --- derived data --------------------------------------------------------
  const round = selectCurrentRound(game);
  const explainer = selectExplainer(game);
  const turn = game.turn;
  const turnTeam = turn ? game.teams[turn.teamIndex] : null;
  const sudden = game.sudden !== undefined;

  const packId = sudden ? SUDDEN_PACK_ID : (round?.packId ?? null);
  const pack = packId ? (packs[packId] ?? getCachedPack(packId)) : undefined;
  const entryById = useMemo(() => {
    const map = new Map<string, Entry>();
    for (const entry of pack?.entries ?? []) map.set(entry.id, entry);
    return map;
  }, [pack]);
  const getEntry = useCallback(
    (entryId: string): Entry | null => entryById.get(entryId) ?? null,
    [entryById],
  );
  const currentEntry = turn?.card ? getEntry(turn.card.entryId) : null;

  const nextRound =
    game.phase === "ROUND_SUMMARY" ? game.rounds[game.roundIndex + 1] : undefined;
  const nextPack = usePackReady(nextRound?.packId ?? null);

  const pausedTurn =
    turn?.pausedRemainingMs != null &&
    (game.phase === "COUNTDOWN" ||
      game.phase === "TURN_ACTIVE" ||
      game.phase === "WORD_ACTIVE" ||
      game.phase === "WORD_HIDDEN" ||
      game.phase === "WORD_DONE");
  const showPaused = pausedTurn || showPausedOverlay;

  // --- actions -------------------------------------------------------------
  const start = useCallback(
    async (settings: Partial<Settings>) => {
      setStarting(true);
      setLobbyRestore(null);
      try {
        await startNew(settings);
      } catch {
        // `packError` from useGame is surfaced in the UI.
      } finally {
        setStarting(false);
      }
    },
    [startNew],
  );

  const backToLobby = useCallback(() => {
    setLobbyRestore(game.settings);
    dispatch({ type: "backToLobby" });
  }, [dispatch, game.settings]);

  const resume = useCallback(async () => {
    setStarting(true);
    try {
      await resumeSaved();
    } finally {
      setStarting(false);
    }
  }, [resumeSaved]);

  const endGame = () => {
    if (window.confirm(t("elias.endGame.confirm"))) {
      dispatch({ type: "endGame" });
    }
  };

  // --- screens -------------------------------------------------------------
  function roundName(kind: RoundKind): string {
    return t(`${roundI18nPrefix(kind)}.name`);
  }

  function turnReminder(): string {
    if (sudden) {
      return t("elias.intro.timerWord", { seconds: SUDDEN_WORD_SECONDS, count: 1 });
    }
    if (!round) return "";
    if (hasSharedTurnClock(round)) {
      return t("elias.intro.timerTurnUnlimited", {
        seconds: round.turnSeconds ?? 111,
      });
    }
    return round.mode === "WORD_TIMER"
      ? t("elias.intro.timerWord", {
          seconds: round.wordSeconds ?? 0,
          count: round.wordsPerTurn ?? 1,
        })
      : t("elias.intro.timerTurn", { seconds: round.turnSeconds ?? 0 });
  }

  if (hub === "whoami") {
    return (
      <div className="whoami whoami-embedded">
        <WhoAmIGame onBackToHub={leaveToHub} />
      </div>
    );
  }

  if (hub === "elias-multi") {
    return (
      <div className="elias-game">
        <div className="elias-screen">
          <MultiLobby onBack={enterEliasModes} />
        </div>
      </div>
    );
  }

  function renderScreen() {
    switch (game.phase) {
      case "LOBBY":
        if (hub === "select" && !pendingResume) {
          return (
            <GameSelect
              onPlayElias={enterEliasModes}
              onPlayWhoAmI={enterWhoAmI}
            />
          );
        }
        if (hub === "elias-mode" && !pendingResume) {
          return (
            <ModeSelect
              onOnePhone={enterEliasOnePhone}
              onMultiPhone={enterEliasMulti}
              onBack={leaveToHub}
            />
          );
        }
        return (
          <Lobby
            pendingResume={pendingResume}
            restoreSettings={lobbyRestore}
            onStart={start}
            onResume={resume}
            onDiscard={discardSaved}
            onBackToMenu={enterEliasModes}
            starting={starting}
            error={packError ? t("elias.errors.packLoad") : null}
          />
        );

      case "ROUND_INTRO":
        if (!round) return null;
        return (
          <RoundIntro
            round={round}
            roundCount={game.rounds.length}
            roundPosition={game.roundIndex + 1}
            startTeamName={game.teams[game.startTeam].name}
            startTeamIndex={game.startTeam}
            tabooForbiddenCount={game.settings.tabooForbiddenCount}
            onBack={game.roundIndex === 0 ? backToLobby : undefined}
            onContinue={() => dispatch({ type: "continue" })}
          />
        );

      case "HAND_OFF":
        if (!explainer || !turnTeam || !turn) return null;
        return (
          <HandOff
            explainerName={explainer.name}
            teamName={turnTeam.name}
            teamIndex={turn.teamIndex}
            canSwap={!sudden && turnTeam.playerIds.length > 1}
            guessersLookAway={!sudden && round?.special === "DRAW_CANVAS"}
            dispatch={dispatch}
          />
        );

      case "TURN_READY":
        if (!explainer || !turn) return null;
        return (
          <TurnReady
            explainerName={explainer.name}
            teamIndex={turn.teamIndex}
            roundName={sudden ? t("elias.word.sudden") : round ? roundName(round.kind) : ""}
            reminder={turnReminder()}
            dispatch={dispatch}
          />
        );

      case "COUNTDOWN": {
        const seconds = Math.max(
          1,
          Math.ceil((remaining ?? COUNTDOWN_MS) / 1000),
        );
        return (
          <div className="elias-screen-body">
            <p className="elias-eyebrow">{t("elias.countdown.getReady")}</p>
            <div className="elias-countdown" role="timer" aria-live="assertive">
              <span key={seconds}>{seconds}</span>
            </div>
          </div>
        );
      }

      case "TURN_ACTIVE":
        if (!round || !turn) return null;
        return (
          <TimedTurn
            round={round}
            turn={turn}
            entry={currentEntry}
            remainingMs={remaining}
            canUndo={selectCanUndo(game, nowMs())}
            dispatch={dispatch}
          />
        );

      case "WORD_HIDDEN":
      case "WORD_ACTIVE":
      case "WORD_DONE": {
        if (!round || !turn) return null;
        const kind: RoundKind = sudden ? "TWENTY_TWO" : round.kind;
        const shared = !sudden && hasSharedTurnClock(round);
        const totalMs = sudden
          ? SUDDEN_WORD_SECONDS * 1000
          : shared
            ? (round.turnSeconds ?? 111) * 1000
            : (round.wordSeconds ?? 22) * 1000;
        return (
          <WordTurn
            phase={game.phase}
            kind={kind}
            sudden={sudden}
            turn={turn}
            wordsPerTurn={sudden ? 1 : (round.wordsPerTurn ?? 1)}
            unlimitedWords={shared}
            totalMs={totalMs}
            remainingMs={remaining}
            guessedPoints={sudden ? 1 : round.points.guessed}
            getEntry={getEntry}
            dispatch={dispatch}
          />
        );
      }

      case "TURN_REVIEW":
        if (!round || !turn || !turnTeam) return null;
        return (
          <TurnReview
            round={round}
            turn={turn}
            explainerName={explainer?.name ?? ""}
            teamName={turnTeam.name}
            getEntry={getEntry}
            dispatch={dispatch}
          />
        );

      case "ROUND_SUMMARY":
        return (
          <>
            <RoundSummary
              game={game}
              isLastRound={!nextRound}
              continueDisabled={!nextPack.ready}
              onContinue={() => dispatch({ type: "continue" })}
            />
            {nextPack.failed ? (
              <div className="elias-banner">
                <span className="error">{t("elias.errors.packLoad")}</span>
                <button type="button" className="btn secondary" onClick={nextPack.retry}>
                  {t("elias.errors.retry")}
                </button>
              </div>
            ) : null}
          </>
        );

      case "RESULT":
        return (
          <Result
            game={game}
            starting={starting}
            onNewGame={() => void start(game.settings)}
            onClose={() => dispatch({ type: "continue" })}
          />
        );

      case "GAME_END":
        return (
          <Result
            game={game}
            closed
            starting={starting}
            onNewGame={() => void start(game.settings)}
            onClose={discardSaved}
          />
        );

      case "SUDDEN_DEATH":
        return (
          <div className="elias-screen-body">
            <p className="elias-eyebrow">{t("elias.word.sudden")}</p>
          </div>
        );

      default:
        return null;
    }
  }

  const inProgress =
    game.phase !== "LOBBY" &&
    game.phase !== "GAME_END" &&
    game.phase !== "RESULT";

  return (
    <div className="elias-game">
      {inProgress ? (
        <header className="elias-scorebar">
          <span className={`elias-scorebar-team ${teamClass(0)}`}>
            {game.teams[0].name} <b>{game.teams[0].score}</b>
          </span>
          <span className="elias-scorebar-round">
            {sudden
              ? t("elias.word.sudden")
              : round
                ? t("elias.intro.roundOf", {
                    n: game.roundIndex + 1,
                    total: game.rounds.length,
                  }) +
                  " · " +
                  roundName(round.kind)
                : ""}
          </span>
          <span className={`elias-scorebar-team ${teamClass(1)}`}>
            <b>{game.teams[1].score}</b> {game.teams[1].name}
          </span>
          <button type="button" className="elias-end" onClick={endGame}>
            {t("elias.endGame.button")}
          </button>
        </header>
      ) : null}

      {packError && game.phase !== "LOBBY" ? (
        <div className="elias-banner">
          <span className="error">{t("elias.errors.packLoad")}</span>
        </div>
      ) : null}
      {saveBlocked ? (
        <div className="elias-banner">
          <span className="notice">{t("elias.errors.saveBlocked")}</span>
        </div>
      ) : null}
      {errorCode ? (
        <div className="elias-banner">
          <span className="error">
            {errorCode === "PACK_NOT_LOADED" || errorCode === "DECK_EMPTY"
              ? t("elias.errors.packLoad")
              : t("elias.errors.generic")}
          </span>
        </div>
      ) : null}
      {loadingPack && game.phase !== "LOBBY" ? (
        <p className="notice elias-loading">{t("elias.loading")}</p>
      ) : null}

      <div className="elias-screen">{renderScreen()}</div>

      {showPaused ? (
        <button type="button" className="elias-paused" onClick={resumeFromPause}>
          <span className="elias-paused-title">{t("elias.paused.title")}</span>
          <span className="elias-paused-hint">{t("elias.paused.hint")}</span>
        </button>
      ) : null}
    </div>
  );
}
