"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TinyTownsBoard } from "@/games/tiny-towns/components/TinyTownsBoard";
import { initTinyTownsGame } from "@/games/tiny-towns/hooks/useTinyTownsSocket";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import { useT } from "@/shared/i18n";
import { isProfileAvatar } from "@/shared/types/profile";
import { errorMessage } from "@/shared/utils/errors";
import type { RoomPlayerView, RoomRow } from "./types";
import { waitForGameReady } from "@/games/tiny-towns/hooks/useTinyTownsSocket";

type RoomLobbyProps = {
  roomId: string;
  userId: string;
  initialRoom: RoomRow;
  initialPlayers: RoomPlayerView[];
};

export function RoomLobby({
  roomId,
  userId,
  initialRoom,
  initialPlayers,
}: RoomLobbyProps) {
  const router = useRouter();
  const t = useT();
  const [room, setRoom] = useState(initialRoom);
  const [players, setPlayers] = useState(initialPlayers);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [engineWaitHint, setEngineWaitHint] = useState(false);
  const [startSeed, setStartSeed] = useState<string | null>(null);
  const [gameMode, setGameMode] = useState<"STANDARD" | "TOWN_HALL" | "SOLO">(
    "STANDARD",
  );

  const isHost = room.host_id === userId;
  const me = useMemo(
    () => players.find((p) => p.user_id === userId),
    [players, userId],
  );

  const refreshPlayers = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const { data: rows, error: playersError } = await supabase
      .from("room_players")
      .select("id, room_id, user_id, seat, is_ready, joined_at")
      .eq("room_id", roomId)
      .order("seat");
    if (playersError) throw playersError;

    const ids = (rows ?? []).map((r) => r.user_id);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, display_name, avatar_emoji")
      .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);

    const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
    setPlayers(
      (rows ?? []).map((row) => {
        const profile = byId.get(row.user_id);
        return {
          ...row,
          display_name: profile?.display_name ?? t("profile.player"),
          avatar_emoji: isProfileAvatar(profile?.avatar_emoji ?? "")
            ? profile!.avatar_emoji
            : "🎲",
        };
      }),
    );
  }, [roomId, t]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`room:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "room_players",
          filter: `room_id=eq.${roomId}`,
        },
        () => {
          void refreshPlayers().catch((err) =>
            setError(errorMessage(err, t("room.syncFailed"))),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            router.push("/lobby");
            return;
          }
          if (payload.new && typeof payload.new === "object") {
            const next = payload.new as RoomRow;
            setRoom(next);
            // Do NOT set engineReady here — DO init may still be in flight on the host.
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, refreshPlayers, router]);

  // Joiners (and host after refresh): wait until DO actually has session state.
  useEffect(() => {
    if (room.status !== "in_game" && room.status !== "starting") {
      setEngineReady(false);
      setEngineWaitHint(false);
      return;
    }
    if (engineReady) return;

    const signal = { cancelled: false };
    setEngineWaitHint(false);
    void (async () => {
      while (!signal.cancelled) {
        const ready = await waitForGameReady(roomId, 60, 250, signal);
        if (signal.cancelled) return;
        if (ready) {
          setEngineReady(true);
          setEngineWaitHint(false);
          setError(null);
          return;
        }
        // Soft hint only — keep polling; host may still be calling init.
        setEngineWaitHint(true);
      }
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [room.status, roomId, engineReady, t]);

  async function toggleReady() {
    if (!me) return;
    setPending("ready");
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.rpc("set_ready", {
        p_room_id: roomId,
        p_ready: !me.is_ready,
      });
      if (error) throw error;
      await refreshPlayers();
    } catch (err) {
      setError(errorMessage(err, t("room.readyFailed")));
    } finally {
      setPending(null);
    }
  }

  async function initEngine(seed: string) {
    const supabase = getSupabaseBrowserClient();
    await refreshPlayers();
    const { data: seats } = await supabase
      .from("room_players")
      .select("user_id, seat")
      .eq("room_id", roomId)
      .order("seat");

    const mode =
      gameMode === "SOLO" && (seats?.length ?? 0) !== 1
        ? "STANDARD"
        : gameMode;

    await initTinyTownsGame({
      roomId,
      seed,
      players: (seats ?? []).map((s) => ({
        id: s.user_id,
        seat: s.seat,
      })),
      options: {
        mode,
        cavernRule: true,
        monuments: true,
      },
    });
    setEngineReady(true);
    setEngineWaitHint(false);
    setError(null);
  }

  async function startGame() {
    setPending("start");
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: session, error } = await supabase.rpc("start_room", {
        p_room_id: roomId,
      });
      if (error) throw error;

      const seed =
        (session as { seed?: string } | null)?.seed ??
        (Array.isArray(session)
          ? (session[0] as { seed?: string } | undefined)?.seed
          : undefined) ??
        crypto.randomUUID();
      setStartSeed(seed);

      // Init DO before flipping UI to "starting" when possible; DB may already
      // be in_game from start_room (realtime). Retry is available if this fails.
      await initEngine(seed);

      const { data: roomRow } = await supabase
        .from("rooms")
        .select("*")
        .eq("id", roomId)
        .single();
      if (roomRow) setRoom(roomRow as RoomRow);
    } catch (err) {
      setError(errorMessage(err, t("room.startFailed")));
      // Room may already be in_game — refresh so host sees retry UI.
      try {
        const supabase = getSupabaseBrowserClient();
        const { data: roomRow } = await supabase
          .from("rooms")
          .select("*")
          .eq("id", roomId)
          .single();
        if (roomRow) setRoom(roomRow as RoomRow);
      } catch {
        // ignore refresh errors
      }
    } finally {
      setPending(null);
    }
  }

  async function retryEngine() {
    setPending("start");
    setError(null);
    try {
      const seed = startSeed ?? crypto.randomUUID();
      setStartSeed(seed);
      await initEngine(seed);
    } catch (err) {
      setError(errorMessage(err, t("room.startFailed")));
    } finally {
      setPending(null);
    }
  }

  async function leaveOrClose() {
    setPending("leave");
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      if (isHost) {
        const { error } = await supabase.rpc("close_room", {
          p_room_id: roomId,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("leave_room", {
          p_room_id: roomId,
        });
        if (error) throw error;
      }
      router.push("/lobby");
    } catch (err) {
      setError(errorMessage(err, t("room.leaveFailed")));
      setPending(null);
    }
  }

  if (
    (room.status === "in_game" || room.status === "starting") &&
    engineReady
  ) {
    return (
      <TinyTownsBoard
        roomId={roomId}
        playerId={userId}
        joinCode={room.join_code}
        playerLabels={players.map((p) => ({
          id: p.user_id,
          displayName: p.display_name,
          avatarEmoji: p.avatar_emoji,
        }))}
        isHost={isHost}
        onEndParty={isHost ? leaveOrClose : undefined}
      />
    );
  }

  if (room.status === "in_game" || room.status === "starting") {
    return (
      <section className="stack">
        <h1>{t("room.startingTitle")}</h1>
        <p className="muted">{t("room.startingHint")}</p>
        {engineWaitHint && (
          <p className="muted">{t("room.engineNotReady")}</p>
        )}
        {isHost && (
          <div className="stack">
            <p className="muted">{t("room.retryEngineHint")}</p>
            <button
              type="button"
              className="btn"
              disabled={pending !== null}
              onClick={retryEngine}
            >
              {pending === "start" ? t("room.starting") : t("room.retryEngine")}
            </button>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <Link href="/lobby" className="btn secondary">
          {t("room.backLobby")}
        </Link>
      </section>
    );
  }

  const modeLabels = {
    STANDARD: t("room.modeStandard"),
    TOWN_HALL: t("room.modeTownHall"),
    SOLO: t("room.modeSolo"),
  } as const;

  return (
    <section className="stack">
      <div>
        <h1>{t("room.title", { code: room.join_code })}</h1>
        <p className="muted">
          {t("room.meta", {
            count: players.length,
            max: room.max_players,
          })}
          {isHost ? t("room.youAreHost") : ""}
        </p>
      </div>

      <div className="card stack">
        <h2 className="card-title">{t("room.players")}</h2>
        <ul className="player-list">
          {players.map((p) => (
            <li key={p.id}>
              <span className="avatar-chip">{p.avatar_emoji}</span>
              <span>
                {p.display_name}
                {p.user_id === userId ? t("room.you") : ""}
                {p.user_id === room.host_id ? t("room.host") : ""}
              </span>
              <span className={p.is_ready ? "ready-yes" : "ready-no"}>
                {p.is_ready ? t("room.ready") : t("room.notReady")}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {isHost && (
        <div className="card stack">
          <h2 className="card-title">{t("room.mode")}</h2>
          <div className="row">
            {(["STANDARD", "TOWN_HALL", "SOLO"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className={gameMode === id ? "btn" : "btn secondary"}
                disabled={id === "SOLO" && players.length !== 1}
                onClick={() => setGameMode(id)}
              >
                {modeLabels[id]}
              </button>
            ))}
          </div>
          <p className="muted">{t("room.modeHint")}</p>
        </div>
      )}

      <div className="row">
        <button
          type="button"
          className="btn"
          disabled={pending !== null || !me}
          onClick={toggleReady}
        >
          {me?.is_ready ? t("room.unready") : t("room.ready")}
        </button>
        {isHost && (
          <button
            type="button"
            className="btn"
            disabled={pending !== null}
            onClick={startGame}
          >
            {pending === "start" ? t("room.starting") : t("room.start")}
          </button>
        )}
        <button
          type="button"
          className="btn secondary"
          disabled={pending !== null}
          onClick={leaveOrClose}
        >
          {isHost ? t("room.closeRoom") : t("room.leave")}
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      <Link href="/lobby" className="btn secondary">
        {t("room.backLobby")}
      </Link>
    </section>
  );
}
