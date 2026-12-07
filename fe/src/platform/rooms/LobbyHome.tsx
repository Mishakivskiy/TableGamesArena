"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import { useT } from "@/shared/i18n";
import type { ProfileAvatar } from "@/shared/types/profile";

type LobbyHomeProps = {
  displayName: string;
  avatarEmoji: ProfileAvatar;
};

export function LobbyHome({ displayName, avatarEmoji }: LobbyHomeProps) {
  const router = useRouter();
  const t = useT();
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"create" | "join" | null>(null);

  async function createRoom() {
    setPending("create");
    setError(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.rpc("create_room", {
        p_max_players: 6,
      });
      if (error) throw error;
      const room = Array.isArray(data) ? data[0] : data;
      if (!room?.id) throw new Error(t("lobby.createFailed"));
      router.push(`/rooms/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("lobby.createFailed"));
      setPending(null);
    }
  }

  async function joinRoom() {
    setPending("join");
    setError(null);
    try {
      const code = joinCode.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        throw new Error(t("lobby.joinCodeInvalid"));
      }
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.rpc("join_room_by_code", {
        p_code: code,
      });
      if (error) throw error;
      const membership = Array.isArray(data) ? data[0] : data;
      if (!membership?.room_id) throw new Error(t("lobby.joinFailed"));
      router.push(`/rooms/${membership.room_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("lobby.joinFailed"));
      setPending(null);
    }
  }

  return (
    <section className="stack">
      <div className="row" style={{ alignItems: "center" }}>
        <span className="avatar-chip" aria-hidden>
          {avatarEmoji}
        </span>
        <div>
          <h1 style={{ marginBottom: 0 }}>{t("lobby.title")}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("lobby.welcome", { name: displayName })}
          </p>
        </div>
      </div>

      <div className="card stack">
        <h2 className="card-title">{t("lobby.eliasTitle")}</h2>
        <p className="muted">{t("lobby.eliasHint")}</p>
        <Link href="/games/elias" className="btn">
          {t("lobby.eliasPlay")}
        </Link>
      </div>

      <div className="card stack">
        <h2 className="card-title">{t("lobby.createTitle")}</h2>
        <p className="muted">{t("lobby.createHint")}</p>
        <button
          type="button"
          className="btn"
          disabled={pending !== null}
          onClick={createRoom}
        >
          {pending === "create" ? t("lobby.creating") : t("lobby.create")}
        </button>
      </div>

      <div className="card stack">
        <h2 className="card-title">{t("lobby.joinTitle")}</h2>
        <label>
          {t("lobby.joinCode")}
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={6}
            placeholder="ABC123"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          className="btn secondary"
          disabled={pending !== null}
          onClick={joinRoom}
        >
          {pending === "join" ? t("lobby.joining") : t("lobby.join")}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="row">
        <Link href="/profile" className="btn secondary">
          {t("lobby.editProfile")}
        </Link>
      </div>
    </section>
  );
}
