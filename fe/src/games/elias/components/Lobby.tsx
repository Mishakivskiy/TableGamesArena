"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n";
import {
  ALL_ROUND_KINDS,
  DEFAULT_ROUND_REPEAT,
  DEFAULT_TABOO_FORBIDDEN,
  MAX_ROUND_COUNT,
  MAX_TABOO_FORBIDDEN,
  MIN_TABOO_FORBIDDEN,
  buildRoundPlan,
  defaultRoundCounts,
  enabledRoundsFromCounts,
  normalizeRoundCounts,
  type DifficultyShift,
  type RoundKind,
  type Settings,
  type TeamFormat,
} from "../engine";
import type { SavedEnvelope } from "../storage/save";
import { InstallPrompt } from "./InstallPrompt";
import { roundI18nPrefix, teamClass } from "./helpers";

/**
 * Range drafts while dragging; commits only on pointer up / keyboard.
 * Uses a ref for “dragging” so the first onChange after pointerdown
 * cannot commit and reflow the party-plan text mid-gesture.
 */
function RoundCountRange({
  value,
  max,
  disabled,
  onCommit,
  label,
}: {
  value: number;
  max: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
  label: string;
}) {
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!draggingRef.current) setDraft(value);
  }, [value]);

  const shown = dragging ? draft : value;

  return (
    <div className="elias-round-slider-control">
      <div className="elias-round-slider-live">
        <span className="elias-round-slider-value" aria-hidden>
          {shown}
        </span>
      </div>
      <label>
        <span className="sr-only">{label}</span>
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={shown}
          disabled={disabled}
          onPointerDown={() => {
            draggingRef.current = true;
            setDragging(true);
            setDraft(value);
          }}
          onChange={(e) => {
            const n = Number(e.target.value);
            setDraft(n);
            // Keyboard / a11y only — never commit during a pointer drag.
            if (!draggingRef.current) onCommit(n);
          }}
          onPointerUp={(e) => {
            const n = Number((e.target as HTMLInputElement).value);
            draggingRef.current = false;
            setDragging(false);
            onCommit(n);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            setDragging(false);
            setDraft(value);
          }}
        />
      </label>
      <span className="elias-round-slider-ticks" aria-hidden>
        {Array.from({ length: max + 1 }, (_, n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </div>
  );
}

type LobbyProps = {
  pendingResume: SavedEnvelope | null;
  /** When set (after back from intro), hydrate the form from these settings. */
  restoreSettings?: Settings | null;
  onStart: (settings: Partial<Settings>) => void | Promise<void>;
  onResume: () => void | Promise<void>;
  onDiscard: () => void;
  onBackToMenu: () => void;
  starting?: boolean;
  error?: string | null;
};

const FORMATS: Array<{ value: TeamFormat; size: number }> = [
  { value: "1v1", size: 1 },
  { value: "2v2", size: 2 },
  { value: "3v3", size: 3 },
];

const DIFFICULTIES: Array<{ value: DifficultyShift; key: string }> = [
  { value: -1, key: "easier" },
  { value: 0, key: "normal" },
  { value: 1, key: "harder" },
];

function sizeOf(format: TeamFormat): number {
  return FORMATS.find((f) => f.value === format)?.size ?? 2;
}

function resize(names: string[], size: number): string[] {
  return Array.from({ length: size }, (_, i) => names[i] ?? "");
}

function playersFromSettings(
  settings: Settings,
  format: TeamFormat,
): [string[], string[]] {
  const size = sizeOf(format);
  const a = (settings.players[0] ?? []).slice(0, size);
  const b = (settings.players[1] ?? []).slice(0, size);
  return [resize(a, size), resize(b, size)];
}

export function Lobby({
  pendingResume,
  restoreSettings = null,
  onStart,
  onResume,
  onDiscard,
  onBackToMenu,
  starting = false,
  error,
}: LobbyProps) {
  const t = useT();
  const [format, setFormat] = useState<TeamFormat>(
    () => restoreSettings?.format ?? "2v2",
  );
  const [teamNames, setTeamNames] = useState<[string, string]>(() => [
    restoreSettings?.teamNames[0] || t("elias.lobby.defaultTeam0"),
    restoreSettings?.teamNames[1] || t("elias.lobby.defaultTeam1"),
  ]);
  const [players, setPlayers] = useState<[string[], string[]]>(() =>
    restoreSettings
      ? playersFromSettings(restoreSettings, restoreSettings.format ?? "2v2")
      : [
          ["", ""],
          ["", ""],
        ],
  );
  const [roundCounts, setRoundCounts] = useState<Record<RoundKind, number>>(
    () =>
      restoreSettings
        ? normalizeRoundCounts(
            restoreSettings.roundCounts,
            restoreSettings.enabledRounds,
            restoreSettings.drawingEnabled,
          )
        : defaultRoundCounts(),
  );
  const [difficulty, setDifficulty] = useState<DifficultyShift>(
    () => restoreSettings?.difficultyShift ?? 0,
  );
  const [tabooForbiddenCount, setTabooForbiddenCount] = useState(
    () => restoreSettings?.tabooForbiddenCount ?? DEFAULT_TABOO_FORBIDDEN,
  );
  const [muted, setMuted] = useState(
    () => !(restoreSettings?.sound ?? true),
  );

  function setRoundCount(kind: RoundKind, value: number) {
    const next = Math.max(0, Math.min(MAX_ROUND_COUNT, Math.floor(value)));
    setRoundCounts((prev) => {
      const totalOthers = ALL_ROUND_KINDS.reduce(
        (sum, k) => sum + (k === kind ? 0 : prev[k] ?? 0),
        0,
      );
      // Keep at least one round in the party — ×1 alone is allowed.
      if (next === 0 && totalOthers === 0) return prev;
      return { ...prev, [kind]: next };
    });
  }

  function onlyThisRound(kind: RoundKind) {
    setRoundCounts(() => {
      const next = { ...defaultRoundCounts([]) };
      next[kind] = 1;
      return next;
    });
  }

  function applyStandardParty() {
    setRoundCounts(defaultRoundCounts());
  }

  function changeFormat(next: TeamFormat) {
    setFormat(next);
    const size = sizeOf(next);
    setPlayers(([a, b]) => [resize(a, size), resize(b, size)]);
  }

  function setPlayerName(team: 0 | 1, seat: number, value: string) {
    setPlayers((prev) => {
      const next: [string[], string[]] = [prev[0].slice(), prev[1].slice()];
      next[team][seat] = value;
      return next;
    });
  }

  function setTeamName(team: 0 | 1, value: string) {
    setTeamNames((prev) => (team === 0 ? [value, prev[1]] : [prev[0], value]));
  }

  const size = sizeOf(format);
  const namesValid =
    players[0].length === size &&
    players[1].length === size &&
    players.every((team) => team.every((name) => name.trim().length > 0));
  const enabledRounds = enabledRoundsFromCounts(roundCounts);
  const partyPlan = buildRoundPlan({
    roundCounts,
    enabledRounds,
    drawingEnabled: enabledRounds.includes("DRAWING"),
  });
  const roundsValid = partyPlan.length > 0;
  const canStart = namesValid && roundsValid && !starting;
  // One-line summary under the sliders (not above) so text changes don't shove the ranges.
  const partyPlanLabel =
    partyPlan.length === 0
      ? t("elias.lobby.partyPlanEmpty")
      : ALL_ROUND_KINDS.filter((k) => (roundCounts[k] ?? 0) > 0)
          .map((k) => `${t(`${roundI18nPrefix(k)}.name`)} ×${roundCounts[k]}`)
          .join(" · ");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canStart) return;
    // Plain copy so start always gets explicit 0/N per kind (no sparse partials).
    const countsPayload = { ...roundCounts };
    void onStart({
      format,
      teamNames: [
        teamNames[0].trim() || t("elias.lobby.defaultTeam0"),
        teamNames[1].trim() || t("elias.lobby.defaultTeam1"),
      ],
      players: [
        players[0].map((n) => n.trim()),
        players[1].map((n) => n.trim()),
      ],
      roundCounts: countsPayload,
      enabledRounds: enabledRoundsFromCounts(countsPayload),
      drawingEnabled: (countsPayload.DRAWING ?? 0) > 0,
      tabooForbiddenCount,
      difficultyShift: difficulty,
      sound: !muted,
      vibration: !muted,
    });
  }

  if (pendingResume) {
    const saved = pendingResume.game;
    return (
      <div className="elias-lobby">
        <button
          type="button"
          className="btn secondary elias-back-menu"
          onClick={onBackToMenu}
        >
          {t("elias.lobby.backToMenu")}
        </button>
        <div className="elias-panel elias-resume">
          <h1>{t("elias.lobby.resumeTitle")}</h1>
          <p className="muted">
            {t("elias.lobby.resumeSummary", {
              team0: saved.teams[0].name,
              team1: saved.teams[1].name,
              round: saved.roundIndex + 1,
              rounds: saved.rounds.length,
            })}
          </p>
          <p className="elias-resume-score">
            <span className="elias-team-0">
              {saved.teams[0].name} {saved.teams[0].score}
            </span>
            <span className="muted"> : </span>
            <span className="elias-team-1">
              {saved.teams[1].score} {saved.teams[1].name}
            </span>
          </p>
          <div className="elias-actions">
            <button
              type="button"
              className="btn elias-btn-big"
              disabled={starting}
              onClick={() => void onResume()}
            >
              {t("elias.lobby.resume")}
            </button>
            <button
              type="button"
              className="btn secondary elias-btn-big"
              disabled={starting}
              onClick={onDiscard}
            >
              {t("elias.lobby.newGame")}
            </button>
          </div>
          {error ? <p className="error">{error}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <form className="elias-lobby" onSubmit={submit}>
      <button
        type="button"
        className="btn secondary elias-back-menu"
        onClick={onBackToMenu}
      >
        {t("elias.lobby.backToMenu")}
      </button>
      <InstallPrompt />
      <div className="elias-panel stack">
        <h1>{t("elias.lobby.title")}</h1>
        <p className="muted">{t("elias.lobby.subtitle")}</p>

        <fieldset className="elias-fieldset">
          <legend>{t("elias.lobby.format")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("elias.lobby.format")}>
            {FORMATS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={format === f.value}
                className={format === f.value ? "is-active" : ""}
                onClick={() => changeFormat(f.value)}
              >
                {f.value}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="elias-teams">
          {([0, 1] as const).map((team) => (
            <fieldset
              key={team}
              className={`elias-fieldset elias-team-card ${teamClass(team)}`}
            >
              <legend>{t("elias.lobby.team", { n: team + 1 })}</legend>
              <label>
                {t("elias.lobby.teamName")}
                <input
                  value={teamNames[team]}
                  maxLength={24}
                  onChange={(e) => setTeamName(team, e.target.value)}
                  autoComplete="off"
                />
              </label>
              {players[team].map((name, seat) => (
                <label key={seat}>
                  {t("elias.lobby.playerLabel", { n: seat + 1 })}
                  <input
                    value={name}
                    maxLength={24}
                    placeholder={t("elias.lobby.playerPlaceholder", {
                      n: seat + 1,
                    })}
                    onChange={(e) => setPlayerName(team, seat, e.target.value)}
                    autoComplete="off"
                    aria-invalid={name.trim().length === 0}
                  />
                </label>
              ))}
            </fieldset>
          ))}
        </div>

        <fieldset className="elias-fieldset">
          <legend>{t("elias.lobby.difficulty")}</legend>
          <div
            className="elias-seg"
            role="radiogroup"
            aria-label={t("elias.lobby.difficulty")}
          >
            {DIFFICULTIES.map((d) => (
              <button
                key={d.value}
                type="button"
                role="radio"
                aria-checked={difficulty === d.value}
                className={difficulty === d.value ? "is-active" : ""}
                onClick={() => setDifficulty(d.value)}
              >
                {t(`elias.lobby.difficulty_${d.key}`)}
              </button>
            ))}
          </div>
          <p className="muted elias-hint">{t("elias.lobby.difficultyHint")}</p>
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("elias.lobby.rounds")}</legend>
          <p className="muted elias-hint">{t("elias.lobby.roundsHint")}</p>
          <div className="elias-party-presets">
            <button
              type="button"
              className="btn secondary"
              onClick={applyStandardParty}
            >
              {t("elias.lobby.presetStandard", { n: DEFAULT_ROUND_REPEAT })}
            </button>
          </div>
          <div className="elias-round-sliders">
            {ALL_ROUND_KINDS.map((kind, index) => {
              const count = roundCounts[kind] ?? 0;
              return (
                <div key={kind} className="elias-round-slider">
                  <div className="elias-round-slider-head">
                    <span className="elias-round-check-title">
                      {t("elias.lobby.roundN", { n: index + 1 })}{" "}
                      {t(`${roundI18nPrefix(kind)}.name`)}
                    </span>
                    <button
                      type="button"
                      className="btn secondary elias-only-this"
                      onClick={() => onlyThisRound(kind)}
                    >
                      {t("elias.lobby.onlyThis")}
                    </button>
                  </div>
                  {kind === "DRAWING" ? (
                    <small className="muted">{t("elias.lobby.drawingHint")}</small>
                  ) : null}
                  {kind === "TURKISH" ? (
                    <small className="muted">{t("elias.lobby.turkishHint")}</small>
                  ) : null}
                  <RoundCountRange
                    value={count}
                    max={MAX_ROUND_COUNT}
                    label={t("elias.lobby.roundCountLabel", {
                      n: index + 1,
                      name: t(`${roundI18nPrefix(kind)}.name`),
                    })}
                    onCommit={(n) => setRoundCount(kind, n)}
                  />
                </div>
              );
            })}
          </div>
          <p className="elias-party-plan" aria-live="polite">
            <strong>
              {t("elias.lobby.partyPlan", { total: partyPlan.length })}
            </strong>
            <span className="elias-party-plan-detail muted">
              {" "}
              · {partyPlanLabel}
            </span>
          </p>
        </fieldset>

        {(roundCounts.TABOO ?? 0) > 0 ? (
          <fieldset className="elias-fieldset">
            <legend>{t("elias.lobby.tabooWords")}</legend>
            <p className="muted elias-hint">{t("elias.lobby.tabooWordsHint")}</p>
            <div className="elias-round-slider">
              <div className="elias-round-slider-head">
                <span className="elias-round-check-title">
                  {t("elias.lobby.tabooWordsLabel")}
                </span>
                <span className="elias-round-slider-value" aria-hidden>
                  {tabooForbiddenCount}
                </span>
              </div>
              <label className="elias-round-slider-control">
                <span className="sr-only">
                  {t("elias.lobby.tabooWordsLabel")}
                </span>
                <input
                  type="range"
                  min={MIN_TABOO_FORBIDDEN}
                  max={MAX_TABOO_FORBIDDEN}
                  step={1}
                  value={tabooForbiddenCount}
                  onChange={(e) =>
                    setTabooForbiddenCount(Number(e.target.value))
                  }
                />
                <span className="elias-round-slider-ticks" aria-hidden>
                  {Array.from(
                    {
                      length: MAX_TABOO_FORBIDDEN - MIN_TABOO_FORBIDDEN + 1,
                    },
                    (_, i) => (
                      <span key={i}>{MIN_TABOO_FORBIDDEN + i}</span>
                    ),
                  )}
                </span>
              </label>
            </div>
          </fieldset>
        ) : null}

        <label className="elias-toggle">
          <input
            type="checkbox"
            checked={muted}
            onChange={(e) => setMuted(e.target.checked)}
          />
          <span>
            {t("elias.lobby.mute")}
            <small className="muted"> {t("elias.lobby.muteHint")}</small>
          </span>
        </label>

        {!namesValid ? (
          <p className="notice">{t("elias.lobby.namesRequired")}</p>
        ) : null}
        {!roundsValid ? (
          <p className="notice">{t("elias.lobby.roundsRequired")}</p>
        ) : null}
        {error ? <p className="error">{error}</p> : null}

        <button
          type="submit"
          className="btn elias-btn-big"
          disabled={!canStart}
        >
          {starting
            ? t("elias.lobby.starting")
            : t("elias.lobby.startWithCount", { total: partyPlan.length })}
        </button>
      </div>
    </form>
  );
}
