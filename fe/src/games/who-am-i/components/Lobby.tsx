"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/shared/i18n";
import {
  validateSettings,
  type ControlMode,
  type DifficultyMode,
  type Settings,
  type TeamMode,
} from "../engine";
import { loadManifest } from "../packs/loader";
import type { WhoAmIManifest } from "../packs/schema";
import {
  DEFAULT_PACK_IDS,
  TURN_SECONDS_OPTIONS,
  draftToSettings,
  loadLobbyDraft,
  saveLobbyDraft,
  type LobbyDraft,
} from "../storage/lobby";
import { clearAllUsedHistory } from "../storage/usedCards";

const DIFFICULTIES: DifficultyMode[] = ["easy", "medium", "hard", "mix"];
const CONTROLS: Array<{ value: ControlMode; key: string }> = [
  { value: "tilt", key: "controlTilt" },
  { value: "tap", key: "controlTap" },
  { value: "both", key: "controlBoth" },
];
const TEAM_MODES: TeamMode[] = ["teams", "ffa"];
const TEAM_SIZES = [1, 2, 3, 4] as const;
const TURNS_PER_SIDE = [1, 2, 3, 4, 5, 6] as const;
const MIN_FFA = 2;
const MAX_FFA = 12;

type ManifestPack = WhoAmIManifest["packs"][number];

function resize(names: string[], size: number): string[] {
  return Array.from({ length: size }, (_, i) => names[i] ?? "");
}

function isTeamPlayers(
  players: LobbyDraft["players"],
): players is [string[], string[]] {
  return (
    players.length === 2 &&
    Array.isArray(players[0]) &&
    Array.isArray(players[1])
  );
}

/** Coerce stored players into the shape the current mode needs. */
function playersForMode(
  mode: TeamMode,
  players: LobbyDraft["players"],
): LobbyDraft["players"] {
  const flat = isTeamPlayers(players)
    ? players[0].flatMap((name, i) => [name, players[1][i] ?? ""])
    : (players as unknown[]).filter((n): n is string => typeof n === "string");

  if (mode === "ffa") {
    return flat.length >= MIN_FFA
      ? flat.slice(0, MAX_FFA)
      : resize(flat, MIN_FFA);
  }
  if (isTeamPlayers(players)) {
    const size = Math.max(1, Math.min(4, players[0].length, players[1].length));
    return [resize(players[0], size), resize(players[1], size)];
  }
  const size = Math.max(1, Math.min(4, Math.ceil(flat.length / 2)));
  return [
    resize(flat.filter((_, i) => i % 2 === 0), size),
    resize(flat.filter((_, i) => i % 2 === 1), size),
  ];
}

function normalizeDraft(draft: LobbyDraft): LobbyDraft {
  return { ...draft, players: playersForMode(draft.teamMode, draft.players) };
}

function trimmedSettings(draft: LobbyDraft): Settings {
  const settings = draftToSettings(draft);
  return {
    ...settings,
    teamNames: [settings.teamNames[0].trim(), settings.teamNames[1].trim()],
    players: isTeamPlayers(settings.players)
      ? [
          settings.players[0].map((n) => n.trim()),
          settings.players[1].map((n) => n.trim()),
        ]
      : (settings.players as string[]).map((n) => n.trim()),
  };
}

type LobbyProps = {
  starting: boolean;
  error: string | null;
  onStart: (settings: Settings) => void | Promise<void>;
  /** Prefer this over navigating away (keeps Elias PWA standalone). */
  onBackToHub?: () => void;
};

export function Lobby({ starting, error, onStart, onBackToHub }: LobbyProps) {
  const t = useT();
  const router = useRouter();
  // localStorage is read after mount so SSR and first client render match.
  const [draft, setDraft] = useState<LobbyDraft | null>(null);
  const [packs, setPacks] = useState<ManifestPack[] | null>(null);
  const [manifestError, setManifestError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(normalizeDraft(loadLobbyDraft()));
  }, []);

  useEffect(() => {
    if (draft) saveLobbyDraft(draft);
  }, [draft]);

  useEffect(() => {
    let alive = true;
    loadManifest()
      .then((m) => {
        if (alive) setPacks(m.packs);
      })
      .catch(() => {
        if (alive) setManifestError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Drop stored pack ids that no longer exist in the manifest.
  useEffect(() => {
    if (!packs || !draft) return;
    const known = new Set(packs.map((p) => p.id));
    const kept = draft.packIds.filter((id) => known.has(id));
    if (kept.length !== draft.packIds.length) {
      setDraft({
        ...draft,
        packIds: kept.length
          ? kept
          : DEFAULT_PACK_IDS.filter((id) => known.has(id)),
      });
    }
  }, [packs, draft]);

  if (!draft) {
    return <div className="whoami-lobby" aria-busy="true" />;
  }

  const update = (patch: Partial<LobbyDraft>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const togglePack = (id: string, on: boolean) => {
    const set = new Set(draft.packIds);
    if (on) set.add(id);
    else set.delete(id);
    update({ packIds: packs ? packs.map((p) => p.id).filter((p) => set.has(p)) : [...set] });
  };

  const setTeamMode = (mode: TeamMode) =>
    update({ teamMode: mode, players: playersForMode(mode, draft.players) });

  const teamPlayers = isTeamPlayers(draft.players) ? draft.players : null;
  const ffaPlayers = teamPlayers ? null : (draft.players as string[]);

  const setTeamSize = (size: number) => {
    if (!teamPlayers) return;
    update({ players: [resize(teamPlayers[0], size), resize(teamPlayers[1], size)] });
  };

  const setTeamPlayer = (team: 0 | 1, seat: number, value: string) => {
    if (!teamPlayers) return;
    const next: [string[], string[]] = [teamPlayers[0].slice(), teamPlayers[1].slice()];
    next[team][seat] = value;
    update({ players: next });
  };

  const setTeamName = (team: 0 | 1, value: string) =>
    update({
      teamNames: team === 0 ? [value, draft.teamNames[1]] : [draft.teamNames[0], value],
    });

  const setFfaPlayer = (seat: number, value: string) => {
    if (!ffaPlayers) return;
    const next = ffaPlayers.slice();
    next[seat] = value;
    update({ players: next });
  };

  const settings = trimmedSettings(draft);
  const invalid = validateSettings(settings);
  const canStart = invalid == null && !starting;
  const invalidMessage =
    invalid == null
      ? null
      : settings.packIds.length === 0
        ? t("whoAmI.lobby.needCategory")
        : t("whoAmI.lobby.needNames");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canStart) return;
    await onStart(settings);
  }

  function resetHistory() {
    clearAllUsedHistory();
    setNotice(t("whoAmI.lobby.historyCleared"));
  }

  return (
    <form className="whoami-lobby" onSubmit={submit}>
      <button
        type="button"
        className="btn secondary whoami-back"
        onClick={() => {
          if (onBackToHub) onBackToHub();
          else router.push("/games/elias");
        }}
      >
        {t("whoAmI.lobby.backGames")}
      </button>

      <div className="elias-panel stack">
        <h1>{t("whoAmI.lobby.title")}</h1>
        <p className="muted">{t("whoAmI.lobby.subtitle")}</p>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.categories")}</legend>
          <div className="whoami-pack-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={!packs}
              onClick={() => update({ packIds: packs?.map((p) => p.id) ?? [] })}
            >
              {t("whoAmI.lobby.all")}
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => update({ packIds: [] })}
            >
              {t("whoAmI.lobby.none")}
            </button>
          </div>
          {manifestError ? (
            <p className="error">{t("elias.errors.packLoad")}</p>
          ) : null}
          <div className="whoami-packs">
            {(packs ?? []).map((pack) => {
              const checked = draft.packIds.includes(pack.id);
              return (
                <label
                  key={pack.id}
                  className={`whoami-pack${checked ? " is-checked" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => togglePack(pack.id, e.target.checked)}
                  />
                  <span className="whoami-pack-name">{pack.name}</span>
                  <span className="whoami-pack-count muted">
                    {t("whoAmI.lobby.cards", { n: pack.entries })}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.difficulty")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.difficulty")}>
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={draft.difficulty === d}
                className={draft.difficulty === d ? "is-active" : ""}
                onClick={() => update({ difficulty: d })}
              >
                {t(`whoAmI.lobby.${d}`)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.control")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.control")}>
            {CONTROLS.map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={draft.controlMode === c.value}
                className={draft.controlMode === c.value ? "is-active" : ""}
                onClick={() => update({ controlMode: c.value })}
              >
                {t(`whoAmI.lobby.${c.key}`)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.teamMode")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.teamMode")}>
            {TEAM_MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={draft.teamMode === m}
                className={draft.teamMode === m ? "is-active" : ""}
                onClick={() => setTeamMode(m)}
              >
                {t(`whoAmI.lobby.${m}`)}
              </button>
            ))}
          </div>

          {teamPlayers ? (
            <>
              <p className="muted elias-hint">{t("whoAmI.lobby.teamSize")}</p>
              <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.teamSize")}>
                {TEAM_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={teamPlayers[0].length === size}
                    className={teamPlayers[0].length === size ? "is-active" : ""}
                    onClick={() => setTeamSize(size)}
                  >
                    {size}v{size}
                  </button>
                ))}
              </div>
              <div className="elias-teams">
                {([0, 1] as const).map((team) => (
                  <fieldset
                    key={team}
                    className={`elias-fieldset elias-team-card elias-team-${team}`}
                  >
                    <legend>{t("whoAmI.lobby.team", { n: team + 1 })}</legend>
                    <label>
                      {t("whoAmI.lobby.teamName")}
                      <input
                        value={draft.teamNames[team]}
                        maxLength={24}
                        autoComplete="off"
                        onChange={(e) => setTeamName(team, e.target.value)}
                      />
                    </label>
                    {teamPlayers[team].map((name, seat) => (
                      <label key={seat}>
                        {t("whoAmI.lobby.player", { n: seat + 1 })}
                        <input
                          value={name}
                          maxLength={24}
                          autoComplete="off"
                          placeholder={t("whoAmI.lobby.playerName")}
                          aria-invalid={name.trim().length === 0}
                          onChange={(e) => setTeamPlayer(team, seat, e.target.value)}
                        />
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </>
          ) : null}

          {ffaPlayers ? (
            <div className="whoami-ffa">
              {ffaPlayers.map((name, seat) => (
                <div key={seat} className="whoami-ffa-row">
                  <label>
                    {t("whoAmI.lobby.player", { n: seat + 1 })}
                    <input
                      value={name}
                      maxLength={24}
                      autoComplete="off"
                      placeholder={t("whoAmI.lobby.playerName")}
                      aria-invalid={name.trim().length === 0}
                      onChange={(e) => setFfaPlayer(seat, e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn secondary whoami-ffa-remove"
                    disabled={ffaPlayers.length <= MIN_FFA}
                    aria-label={t("whoAmI.lobby.removePlayer", { n: seat + 1 })}
                    onClick={() =>
                      update({ players: ffaPlayers.filter((_, i) => i !== seat) })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn secondary"
                disabled={ffaPlayers.length >= MAX_FFA}
                onClick={() => update({ players: [...ffaPlayers, ""] })}
              >
                {t("whoAmI.lobby.addPlayer")}
              </button>
            </div>
          ) : null}
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.turnSeconds")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.turnSeconds")}>
            {TURN_SECONDS_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={draft.turnSeconds === s}
                className={draft.turnSeconds === s ? "is-active" : ""}
                onClick={() => update({ turnSeconds: s })}
              >
                {t("whoAmI.lobby.seconds", { n: s })}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="elias-fieldset">
          <legend>{t("whoAmI.lobby.turnsPerSide")}</legend>
          <div className="elias-seg" role="radiogroup" aria-label={t("whoAmI.lobby.turnsPerSide")}>
            {TURNS_PER_SIDE.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={draft.turnsPerSide === n}
                className={draft.turnsPerSide === n ? "is-active" : ""}
                onClick={() => update({ turnsPerSide: n })}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="elias-toggle">
          <input
            type="checkbox"
            checked={!draft.sound}
            onChange={(e) => update({ sound: !e.target.checked })}
          />
          <span>{t("whoAmI.lobby.mute")}</span>
        </label>

        {invalidMessage ? <p className="notice">{invalidMessage}</p> : null}
        {error ? <p className="error">{error}</p> : null}
        {notice ? <p className="notice">{notice}</p> : null}

        <button type="submit" className="btn elias-btn-big" disabled={!canStart}>
          {starting ? t("whoAmI.lobby.starting") : t("whoAmI.lobby.start")}
        </button>

        <button type="button" className="btn secondary" onClick={resetHistory}>
          {t("whoAmI.lobby.resetHistory")}
        </button>
      </div>
    </form>
  );
}
