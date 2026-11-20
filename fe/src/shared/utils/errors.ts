/** Best-effort message from Supabase / thrown values. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null) {
    const maybe = err as { message?: unknown; details?: unknown; hint?: unknown };
    if (typeof maybe.message === "string" && maybe.message) {
      const extra = [maybe.details, maybe.hint]
        .filter((v): v is string => typeof v === "string" && v.length > 0)
        .join(" — ");
      return extra ? `${maybe.message} (${extra})` : maybe.message;
    }
  }
  return fallback;
}
