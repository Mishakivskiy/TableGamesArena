"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/shared/i18n";

export function GateForm() {
  const router = useRouter();
  const t = useT();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/gate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? t("gate.wrongPassword"));
      }
      router.replace("/lobby");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("gate.wrongPassword"));
      setPending(false);
    }
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <label>
        {t("gate.password")}
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? t("gate.checking") : t("gate.enter")}
      </button>
    </form>
  );
}
