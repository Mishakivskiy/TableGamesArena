"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createEliasParty,
  eliasPartyWsUrl,
  type PartyClientMessage,
  type PartyDeviceView,
  type PartyServerMessage,
  type PartySnapshot,
} from "./api";
import { isValidRoomCode, normalizeRoomCode } from "./code";

type ConnStatus = "idle" | "connecting" | "open" | "closed" | "error";

export type EliasPartyView = {
  status: ConnStatus;
  code: string | null;
  lobby: PartySnapshot | null;
  canStart: boolean;
  view: PartyDeviceView | null;
  hostDeviceId: string | null;
  error: string | null;
  create: (input: { deviceId: string; name: string }) => Promise<void>;
  join: (input: {
    deviceId: string;
    name: string;
    code: string;
  }) => Promise<void>;
  send: (msg: PartyClientMessage) => void;
  leave: () => void;
  reset: () => void;
};

export function useEliasParty(): EliasPartyView {
  const [status, setStatus] = useState<ConnStatus>("idle");
  const [code, setCode] = useState<string | null>(null);
  const [lobby, setLobby] = useState<PartySnapshot | null>(null);
  const [canStart, setCanStart] = useState(false);
  const [view, setView] = useState<PartyDeviceView | null>(null);
  const [hostDeviceId, setHostDeviceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const intentionalClose = useRef(false);
  const sessionRef = useRef<{
    code: string;
    deviceId: string;
    name: string;
  } | null>(null);

  const clearSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (!ws) return;
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    try {
      ws.close();
    } catch {
      /* ignore */
    }
  }, []);

  const connect = useCallback(
    (session: { code: string; deviceId: string; name: string }) => {
      intentionalClose.current = false;
      sessionRef.current = session;
      clearSocket();
      setStatus("connecting");
      setError(null);
      setCode(session.code);

      const ws = new WebSocket(eliasPartyWsUrl(session));
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus("open");
        setError(null);
      };

      ws.onmessage = (ev) => {
        let msg: PartyServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as PartyServerMessage;
        } catch {
          return;
        }
        if (msg.type === "lobby") {
          setLobby(msg.lobby);
          setCanStart(msg.canStart);
          setHostDeviceId(msg.lobby.hostDeviceId);
          setCode(msg.lobby.code);
          setView(null);
          return;
        }
        if (msg.type === "view") {
          setView(msg.view);
          setHostDeviceId(msg.hostDeviceId);
          setLobby(null);
          return;
        }
        if (msg.type === "error") {
          setError(msg.errorCode || msg.errorMessage);
          return;
        }
        if (msg.type === "closed") {
          setLobby(null);
          setView(null);
          setCanStart(false);
          setStatus("closed");
          setError(null);
        }
      };

      ws.onerror = () => {
        setStatus("error");
        setError("WS_ERROR");
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (intentionalClose.current) {
          setStatus("idle");
          return;
        }
        setStatus((prev) => (prev === "error" ? prev : "closed"));
        const again = sessionRef.current;
        if (!again) return;
        window.setTimeout(() => {
          if (intentionalClose.current || wsRef.current) return;
          if (sessionRef.current?.code !== again.code) return;
          connect(again);
        }, 800);
      };
    },
    [clearSocket],
  );

  const create = useCallback(
    async (input: { deviceId: string; name: string }) => {
      setError(null);
      setStatus("connecting");
      try {
        const created = await createEliasParty(input);
        connect({
          code: created.code,
          deviceId: input.deviceId,
          name: input.name.trim(),
        });
      } catch (err) {
        setStatus("error");
        setError(err instanceof Error ? err.message : "CREATE_FAILED");
      }
    },
    [connect],
  );

  const join = useCallback(
    async (input: { deviceId: string; name: string; code: string }) => {
      const code = normalizeRoomCode(input.code);
      if (!isValidRoomCode(code)) {
        setError("CODE_INVALID");
        return;
      }
      setError(null);
      connect({
        code,
        deviceId: input.deviceId,
        name: input.name.trim() || "Player",
      });
    },
    [connect],
  );

  const send = useCallback((msg: PartyClientMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(msg));
  }, []);

  const leave = useCallback(() => {
    intentionalClose.current = true;
    send({ type: "leave" });
    clearSocket();
    sessionRef.current = null;
    setLobby(null);
    setView(null);
    setCanStart(false);
    setCode(null);
    setHostDeviceId(null);
    setStatus("idle");
    setError(null);
  }, [clearSocket, send]);

  const reset = useCallback(() => {
    intentionalClose.current = true;
    clearSocket();
    sessionRef.current = null;
    setLobby(null);
    setView(null);
    setCanStart(false);
    setCode(null);
    setHostDeviceId(null);
    setStatus("idle");
    setError(null);
  }, [clearSocket]);

  useEffect(
    () => () => {
      intentionalClose.current = true;
      clearSocket();
    },
    [clearSocket],
  );

  return {
    status,
    code,
    lobby,
    canStart,
    view,
    hostDeviceId,
    error,
    create,
    join,
    send,
    leave,
    reset,
  };
}
