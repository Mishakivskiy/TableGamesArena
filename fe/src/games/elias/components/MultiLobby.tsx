"use client";

import { useMemo, useState } from "react";
import { useT } from "@/shared/i18n";
import {
  getOrCreateDeviceId,
  isValidRoomCode,
  loadDisplayName,
  normalizeRoomCode,
  saveDisplayName,
  useEliasParty,
  type PartyOptions,
  type TeamIndex,
} from "../multi";
import { MultiPartySettings } from "./MultiPartySettings";
import { MultiPlay } from "./MultiPlay";

type MultiLobbyProps = {
  onBack: () => void;
};

function mapError(
  t: ReturnType<typeof useT>,
  code: string | null,
): string | null {
  if (!code) return null;
  switch (code) {
    case "NAME_REQUIRED":
      return t("elias.multi.errors.nameRequired");
    case "CODE_INVALID":
      return t("elias.multi.errors.codeInvalid");
    case "DEVICE_INVALID":
      return t("elias.multi.errors.deviceInvalid");
    case "TEAM_REQUIRED":
      return t("elias.multi.errors.teamRequired");
    case "ROOM_FULL":
      return t("elias.multi.errors.roomFull");
    case "ROOM_MISSING":
    case "Not found":
      return t("elias.multi.errors.roomMissing");
    case "LOBBY_NOT_READY":
      return t("elias.multi.errors.lobbyNotReady");
    case "ROUNDS_REQUIRED":
      return t("elias.lobby.roundsRequired");
    case "FORBIDDEN":
      return t("elias.multi.errors.hostOnly");
    case "WS_ERROR":
    case "CREATE_FAILED":
      return t("elias.multi.errors.network");
    default:
      return t("elias.multi.errors.generic");
  }
}

export function MultiLobby({ onBack }: MultiLobbyProps) {
  const t = useT();
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const [name, setName] = useState(() => loadDisplayName());
  const [joinCode, setJoinCode] = useState("");
  const party = useEliasParty();

  const self = party.lobby?.seats.find((s) => s.deviceId === deviceId);
  const isHost = (party.hostDeviceId ?? party.lobby?.hostDeviceId) === deviceId;
  const inLobby = Boolean(party.lobby);
  const inPlay = Boolean(party.view);
  const busy =
    party.status === "connecting" ||
    (party.status === "open" && !party.lobby && !party.view);

  if (inPlay && party.view) {
    return (
      <MultiPlay
        view={party.view}
        code={party.code}
        onSend={party.send}
        onLeave={party.leave}
      />
    );
  }

  const onCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    saveDisplayName(trimmed);
    void party.create({ deviceId, name: trimmed });
  };

  const onJoin = () => {
    const code = normalizeRoomCode(joinCode);
    if (!isValidRoomCode(code)) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    saveDisplayName(trimmed);
    void party.join({ deviceId, name: trimmed, code });
  };

  if (!inLobby) {
    return (
      <section className="elias-lobby">
        <button
          type="button"
          className="btn secondary elias-back-menu"
          onClick={() => {
            party.reset();
            onBack();
          }}
        >
          {t("elias.multi.backToModes")}
        </button>

        <div className="elias-panel stack">
          <h1>{t("elias.multi.title")}</h1>
          <p className="muted">{t("elias.multi.subtitle")}</p>

          <label className="elias-fieldset stack">
            <span>{t("elias.multi.yourName")}</span>
            <input
              value={name}
              maxLength={24}
              autoComplete="nickname"
              placeholder={t("elias.multi.namePlaceholder")}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <div className="stack">
            <button
              type="button"
              className="btn elias-btn-big"
              disabled={busy || !name.trim()}
              onClick={onCreate}
            >
              {busy ? t("elias.multi.connecting") : t("elias.multi.create")}
            </button>
            <p className="muted elias-hint">{t("elias.multi.createHint")}</p>
          </div>

          <fieldset className="elias-fieldset stack">
            <legend>{t("elias.multi.joinTitle")}</legend>
            <input
              value={joinCode}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={8}
              placeholder="ABC123"
              onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
            />
            <button
              type="button"
              className="btn"
              disabled={
                busy ||
                !name.trim() ||
                !isValidRoomCode(normalizeRoomCode(joinCode))
              }
              onClick={onJoin}
            >
              {t("elias.multi.join")}
            </button>
          </fieldset>

          {party.error ? (
            <p className="error">{mapError(t, party.error)}</p>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className="elias-lobby">
      <button
        type="button"
        className="btn secondary elias-back-menu"
        onClick={() => party.leave()}
      >
        {t("elias.multi.leave")}
      </button>

      <div className="elias-panel stack">
        <p className="elias-eyebrow">{t("elias.multi.roomCode")}</p>
        <h1 className="elias-multi-code">{party.code}</h1>
        <p className="muted">{t("elias.multi.shareHint")}</p>
        {party.status !== "open" ? (
          <p className="muted elias-hint">{t("elias.multi.reconnecting")}</p>
        ) : null}

        <fieldset className="elias-fieldset">
          <legend>{t("elias.multi.yourTeam")}</legend>
          <div
            className="elias-seg"
            role="radiogroup"
            aria-label={t("elias.multi.yourTeam")}
          >
            <button
              type="button"
              role="radio"
              aria-checked={self?.teamIndex === 0}
              className={self?.teamIndex === 0 ? "is-active" : ""}
              onClick={() =>
                party.send({ type: "setTeam", teamIndex: 0 as TeamIndex })
              }
            >
              {party.lobby?.options.teamNames[0] ?? t("elias.lobby.defaultTeam0")}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={self?.teamIndex === 1}
              className={self?.teamIndex === 1 ? "is-active" : ""}
              onClick={() =>
                party.send({ type: "setTeam", teamIndex: 1 as TeamIndex })
              }
            >
              {party.lobby?.options.teamNames[1] ?? t("elias.lobby.defaultTeam1")}
            </button>
          </div>
        </fieldset>

        {party.lobby?.options ? (
          <MultiPartySettings
            options={party.lobby.options}
            editable={isHost && party.status === "open"}
            onChange={(options: PartyOptions) =>
              party.send({ type: "setOptions", options })
            }
          />
        ) : null}

        <ul className="elias-multi-seats">
          {party.lobby?.seats.map((seat) => (
            <li key={seat.deviceId} className="elias-multi-seat">
              <strong>
                {seat.name}
                {seat.deviceId === deviceId ? ` · ${t("elias.multi.you")}` : ""}
                {seat.deviceId === party.lobby?.hostDeviceId
                  ? ` · ${t("elias.multi.host")}`
                  : ""}
              </strong>
              <span className="muted">
                {seat.teamIndex == null
                  ? t("elias.multi.noTeam")
                  : t("elias.lobby.team", { n: seat.teamIndex + 1 })}
                {" · "}
                {seat.ready
                  ? t("elias.multi.readyOn")
                  : t("elias.multi.readyOff")}
              </span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="btn elias-btn-big"
          onClick={() =>
            party.send({ type: "setReady", ready: !self?.ready })
          }
          disabled={self?.teamIndex == null || party.status !== "open"}
        >
          {self?.ready ? t("elias.multi.unready") : t("elias.multi.ready")}
        </button>

        {isHost ? (
          <button
            type="button"
            className="btn elias-btn-big"
            disabled={!party.canStart || party.status !== "open"}
            onClick={() => party.send({ type: "start" })}
          >
            {t("elias.lobby.startWithCount", {
              total: party.lobby?.planTotal ?? 0,
            })}
          </button>
        ) : (
          <p className="muted elias-hint">{t("elias.multi.waitHost")}</p>
        )}

        <p className="muted elias-hint">{t("elias.multi.voiceHint")}</p>
        {party.error ? (
          <p className="error">{mapError(t, party.error)}</p>
        ) : null}
      </div>
    </section>
  );
}
