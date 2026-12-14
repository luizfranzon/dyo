export type Timer =
  | { readonly status: "ready"; readonly durationMs: number }
  | { readonly status: "running"; readonly durationMs: number; readonly endsAt: number }
  | { readonly status: "paused"; readonly durationMs: number; readonly remainingMs: number };

const MINUTE = 60_000;
const MIN_DURATION = MINUTE;
const MAX_DURATION = 180 * MINUTE;

export const readyTimer = (durationMs: number): Timer => ({ status: "ready", durationMs });

export const remainingMs = (timer: Timer, now: number): number => {
  switch (timer.status) {
    case "ready":
      return timer.durationMs;
    case "running":
      return Math.max(timer.endsAt - now, 0);
    case "paused":
      return timer.remainingMs;
  }
};

export const adjustDuration = (timer: Timer, minutes: number): Timer => {
  if (timer.status !== "ready") return timer;

  const next = timer.durationMs + minutes * MINUTE;

  return readyTimer(Math.min(Math.max(next, MIN_DURATION), MAX_DURATION));
};

export const startTimer = (timer: Timer, now: number): Timer => {
  if (timer.status === "running") return timer;

  return {
    status: "running",
    durationMs: timer.durationMs,
    endsAt: now + remainingMs(timer, now),
  };
};

export const pauseTimer = (timer: Timer, now: number): Timer => {
  if (timer.status !== "running") return timer;

  return { status: "paused", durationMs: timer.durationMs, remainingMs: remainingMs(timer, now) };
};

export const formatRemaining = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000);

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};
