"use client";

import { useT } from "@/shared/i18n";

export function LoginError({ error }: { error: string }) {
  const t = useT();
  return (
    <p className="error">
      {error === "missing_code"
        ? t("auth.signInFailed")
        : t("auth.signInFailedDetail", { error })}
    </p>
  );
}
