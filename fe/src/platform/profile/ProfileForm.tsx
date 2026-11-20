"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { getSupabaseBrowserClient } from "@/shared/api/supabase";
import { useT } from "@/shared/i18n";
import {
  PROFILE_AVATARS,
  type Profile,
  type ProfileAvatar,
} from "@/shared/types/profile";

type ProfileFormProps = {
  profile: Profile;
};

export function ProfileForm({ profile }: ProfileFormProps) {
  const router = useRouter();
  const t = useT();
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [avatar, setAvatar] = useState<ProfileAvatar>(profile.avatar_emoji);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSave() {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      const name = displayName.trim();
      if (name.length < 1 || name.length > 32) {
        throw new Error(t("profile.nameLength"));
      }
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name, avatar_emoji: avatar })
        .eq("id", profile.id);
      if (error) throw error;
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profile.saveFailed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="card stack">
      <h1>{t("profile.title")}</h1>
      <p className="muted">{t("profile.subtitle")}</p>

      <div className="avatar-preview" aria-hidden>
        <span className="avatar-preview-emoji">{avatar}</span>
        <span>{displayName.trim() || t("profile.player")}</span>
      </div>

      <label>
        {t("profile.displayName")}
        <input
          type="text"
          value={displayName}
          maxLength={32}
          onChange={(e) => {
            setDisplayName(e.target.value);
            setSaved(false);
          }}
        />
      </label>

      <fieldset className="avatar-picker">
        <legend>{t("profile.avatar")}</legend>
        <div className="avatar-grid">
          {PROFILE_AVATARS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={
                emoji === avatar ? "avatar-option selected" : "avatar-option"
              }
              onClick={() => {
                setAvatar(emoji);
                setSaved(false);
              }}
              aria-pressed={emoji === avatar}
              aria-label={t("profile.chooseAvatar", { emoji })}
            >
              {emoji}
            </button>
          ))}
        </div>
      </fieldset>

      {error && <p className="error">{error}</p>}
      {saved && <p className="notice">{t("profile.saved")}</p>}

      <button type="button" className="btn" disabled={pending} onClick={onSave}>
        {pending ? t("profile.saving") : t("profile.save")}
      </button>
    </div>
  );
}
