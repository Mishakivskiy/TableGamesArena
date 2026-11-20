"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_URL, WS_URL } from "@/shared/api/config";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import type { TinyTownsView } from "../types";

type Status = "connecting" | "open" | "closed" | "error";

function wsBase(): string {
  if (WS_URL) return WS_URL.replace(/\/$/, "");
  if (API_URL) {
    return API_URL.replace(/^http/, "ws").replace(/\/$/, "");
  }
  return "ws://localhost:8787";
}

export function apiBase(): string {
  return (API_URL || "http://localhost:8787").replace(/\/$/, "");
}

/** Wait until the Durable Object has game state (after host init). */
export async function waitForGameReady(
  roomId: string,
  attempts = 120,
  delayMs = 250,
  signal?: { cancelled: boolean },
): Promise<boolean> {
  const base = apiBase();
  for (let i = 0; i < attempts; i += 1) {
    if (signal?.cancelled) return false;
    try {
      const res = await fetch(`${base}/rooms/${roomId}/status`);
      if (res.ok) {
        const body = (await res.json()) as { ready?: boolean };
        if (body.ready) return true;
      }
    } catch {
      // worker / DO still cold-starting, or host has not called init yet
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}

export function useTinyTownsSocket(
  roomId: string,
  playerId: string,
  enabled: boolean,
) {
  const [status, setStatus] = useState<Status>("connecting");
  const [view, setView] = useState<TinyTownsView | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  /** In-flight command — resent with the same commandId after reconnect. */
  const pendingRef = useRef<{
    commandId: string;
    raw: string;
  } | null>(null);

  useEffect(() => {
    if (!enabled || !roomId || !playerId) return;

    const signal = { cancelled: false };
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = async () => {
      if (signal.cancelled) return;
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setStatus("error");
        setLastError("Not signed in — refresh or sign in again.");
        return;
      }
      const params = new URLSearchParams({
        access_token: accessToken,
        playerId,
      });
      const url = `${wsBase()}/rooms/${roomId}/ws?${params.toString()}`;
      ws = new WebSocket(url);
      wsRef.current = ws;
      setStatus("connecting");

      ws.onopen = () => {
        if (signal.cancelled) return;
        setStatus("open");
        setLastError(null);
        const pending = pendingRef.current;
        if (pending && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(pending.raw);
        }
      };
      ws.onmessage = (ev) => {
        if (signal.cancelled) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type: string;
            view?: TinyTownsView;
            commandId?: string;
            errorMessage?: string;
            errorCode?: string;
          };
          if (msg.type === "view" && msg.view) setView(msg.view);
          if (
            (msg.type === "ack" || msg.type === "error") &&
            msg.commandId &&
            pendingRef.current?.commandId === msg.commandId
          ) {
            pendingRef.current = null;
          }
          if (msg.type === "error") {
            setLastError(
              [msg.errorCode, msg.errorMessage].filter(Boolean).join(": ") ||
                "Command failed",
            );
          }
        } catch {
          setLastError("Bad server message");
        }
      };
      ws.onerror = () => {
        // onclose handles retry; avoid sticky false alarms from Strict Mode teardown
      };
      ws.onclose = () => {
        if (signal.cancelled) return;
        setStatus("closed");
        wsRef.current = null;
        retryTimer = setTimeout(() => {
          void connect();
        }, 750);
      };
    };

    void (async () => {
      // Joiners often arrive before the host finishes DO init — keep polling.
      setStatus("connecting");
      setLastError(null);
      while (!signal.cancelled) {
        const ready = await waitForGameReady(roomId, 60, 250, signal);
        if (signal.cancelled) return;
        if (ready) {
          await connect();
          return;
        }
      }
    })();

    return () => {
      signal.cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
      wsRef.current = null;
    };
  }, [roomId, playerId, enabled]);

  const sendCommand = useCallback(
    (type: string, payload: unknown) => {
      const sock = wsRef.current;
      if (!sock || sock.readyState !== WebSocket.OPEN) {
        setLastError("Socket not connected yet — wait a moment and retry.");
        return;
      }
      if (pendingRef.current) {
        setLastError("Previous command still in flight — wait for ack.");
        return;
      }
      setLastError(null);
      const commandId = crypto.randomUUID();
      const raw = JSON.stringify({
        roomId,
        gameId: "tiny-towns",
        playerId,
        commandId,
        type,
        payload,
      });
      pendingRef.current = { commandId, raw };
      sock.send(raw);
    },
    [roomId, playerId],
  );

  return { status, view, lastError, setLastError, sendCommand };
}

export async function initTinyTownsGame(input: {
  roomId: string;
  seed: string;
  players: { id: string; seat: number }[];
  options?: Record<string, unknown>;
}): Promise<void> {
  const base = apiBase();
  const supabase = getSupabaseBrowserClient();
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    throw new Error("Not signed in — cannot start the game engine.");
  }

  const payload = JSON.stringify({
    seed: input.seed,
    players: input.players,
    options: input.options ?? {
      mode: "STANDARD",
      cavernRule: true,
      monuments: true,
    },
  });

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(`${base}/rooms/${input.roomId}/init`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: payload,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          errorMessage?: string;
          message?: string;
        } | null;
        throw new Error(
          body?.errorMessage ||
            body?.message ||
            body?.error ||
            `Init failed (${res.status})`,
        );
      }
      return;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const transient =
        msg === "Failed to fetch" ||
        msg.includes("NetworkError") ||
        msg.includes("network");
      if (!transient || attempt === 3) break;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }

  if (lastErr instanceof Error) {
    if (lastErr.message === "Failed to fetch") {
      throw new Error(
        `Cannot reach game API at ${base}. Is the API Worker up?`,
      );
    }
    throw lastErr;
  }
  throw new Error("Init failed");
}
