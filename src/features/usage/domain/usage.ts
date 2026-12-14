export type Provider = "claude" | "codex";

export interface UsageWindow {
  readonly minutes: number;
  readonly usedPercent: number;
  /** Epoch milliseconds. */
  readonly resetsAt: number;
}

export interface UsageReading {
  readonly windows: readonly UsageWindow[];
  readonly readAt: number;
}

export type Usage =
  | { readonly status: "loading" }
  | { readonly status: "noData" }
  | { readonly status: "disconnected" }
  | { readonly status: "failed" }
  | { readonly status: "unlimited" }
  | ({ readonly status: "ready" } & UsageReading);

export const STALE_AFTER_MS = 30 * 60_000;

export const fromReading = (reading: UsageReading): Usage =>
  reading.windows.length === 0
    ? { status: "unlimited" }
    : {
        status: "ready",
        readAt: reading.readAt,
        windows: reading.windows.toSorted((a, b) => a.minutes - b.minutes),
      };

export const windowLabel = (minutes: number): string =>
  minutes >= 1440 ? `${Math.round(minutes / 1440)}d` : `${Math.round(minutes / 60)}h`;

/** Time left, in the two largest units. */
export const untilReset = (leftMs: number): string => {
  const minutes = Math.max(Math.ceil(leftMs / 60_000), 0);
  if (minutes < 60) return `${minutes}min`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, "0")}min`;

  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

/** How old a reading is, only once it is old enough to matter. */
export const staleAge = (readAt: number, now: number): string | null => {
  const elapsed = now - readAt;
  if (elapsed < STALE_AFTER_MS) return null;

  const hours = Math.floor(elapsed / 3_600_000);

  return hours < 1 ? `Há ${Math.floor(elapsed / 60_000)} min` : `Há ${hours} h`;
};
