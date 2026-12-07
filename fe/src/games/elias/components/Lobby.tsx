"use client";

import { useState, type FormEvent } from "react";
import { useT } from "@/shared/i18n";
import {
  ALL_ROUND_KINDS,
  DEFAULT_ENABLED_ROUNDS,
  type DifficultyShift,
  type RoundKind,
  type Settings,
  type TeamFormat,
} from "../engine";
import type { SavedEnvelope } from "../storage/save";
import { InstallPrompt } from "./InstallPrompt";
import { roundI18nPrefix, teamClass } from "./helpers";

type LobbyProps = {
  pendingResume: SavedEnvelope | null;
  onStart: (settings: Partial<Settings>) => void | Promise<void>;
  onResume: () => void | Promise<void>;
  onDiscard: () => void;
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

export function Lobby({
  pendingResume,
  onStart,
  onResume,
  onDiscard,
  starting = false,
  error,
}: LobbyProps) {
  const t = useT();
  const [format, setFormat] = useState<TeamFormat>("2v2");
  const [teamNames, setTeamNames] = useState<[string, string]>([
    t("elias.lobby.defaultTeam0"),
    t("elias.lobby.defaultTeam1"),
  ]);
  const [players, setPlayers] = useState<[string[], string[]]>([
    ["", ""],
    ["", ""],
  ]);
  const [enabledRounds, setEnabledRounds] = useState<RoundKind[]>([
    ...DEFAULT_ENABLED_ROUNDS,
  ]);
  const [difficulty, setDifficulty] = useState<DifficultyShift>(0);
  const [muted, setMuted] = useState(false);

  function toggleRound(kind: RoundKind) {
    setEnabledRounds((prev) => {
      if (prev.includes(kind)) {
        if (prev.length <= 1) return prev;
        return ALL_ROUND_KINDS.filter((k) => prev.includes(k) && k !== kind);
      }
      return ALL_ROUND_KINDS.filter((k) => prev.includes(k) || k === kind);
    });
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
  const roundsValid = enabledRounds.length > 0;
  const canStart = namesValid && roundsValid && !starting;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canStart) return;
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
      enabledRounds,
      drawingEnabled: enabledRounds.includes("DRAWING"),
      difficultyShift: difficulty,
      sound: !muted,
      vibration: !muted,
    });
  }

  if (pendingResume) {
    const saved = pendingResume.game;
    return (
      <div className="elias-lobby">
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
          <div className="elias-round-checks">
            {ALL_ROUND_KINDS.map((kind, index) => {
              const checked = enabledRounds.includes(kind);
              return (
                <label key={kind} className="elias-toggle">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={checked && enabledRounds.length === 1}
                    onChange={() => toggleRound(kind)}
                  />
                  <span>
                    <span className="elias-round-check-title">
                      {t("elias.lobby.roundN", { n: index + 1 })}{" "}
                      {t(`${roundI18nPrefix(kind)}.name`)}
                    </span>
                    {kind === "DRAWING" ? (
                      <small className="muted">
                        {" "}
                        {t("elias.lobby.drawingHint")}
                      </small>
                    ) : null}
                    {kind === "TURKISH" ? (
                      <small className="muted">
                        {" "}
                        {t("elias.lobby.turkishHint")}
                      </small>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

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
          {starting ? t("elias.lobby.starting") : t("elias.lobby.start")}
        </button>
      </div>
    </form>
  );
}
