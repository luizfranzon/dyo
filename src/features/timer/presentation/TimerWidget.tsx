import { from, Match, Show, Switch } from "solid-js";

import type { TimerSnapshot, TimerSource } from "../application/timer-source";

import "./timer.css";

const clockFace = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const rest = String(seconds % 60).padStart(2, "0");

  return hours > 0 ? `${hours}:${minutes}:${rest}` : `${minutes}:${rest}`;
};

export const TimerWidget = (props: { timer: TimerSource }) => {
  const snapshot = from<TimerSnapshot>((set) => props.timer.subscribe((next) => set(() => next)));
  const status = () => snapshot()?.status ?? "ready";
  const fraction = () => {
    const current = snapshot();

    return current && current.durationMs > 0 ? current.remainingMs / current.durationMs : 1;
  };

  return (
    <div class="timer-widget" data-tone="coral" data-status={status()}>
      <div class="timer-header">
        <span class="icon" data-icon="timer" />
        <span>Timer</span>
        <Show when={status() !== "ready"}>
          <button
            type="button"
            class="timer-cancel"
            aria-label="Cancelar timer"
            title="Cancelar timer"
            onClick={() => props.timer.cancel()}
          >
            <span class="icon" data-icon="close" />
          </button>
        </Show>
      </div>
      <div class="timer-face">
        <strong
          class="timer-time"
          title={status() === "ready" ? "Role para mudar os minutos" : undefined}
          onWheel={(event) => {
            if (status() !== "ready" || event.deltaY === 0) return;
            props.timer.adjust(event.deltaY < 0 ? 1 : -1);
          }}
        >
          {clockFace(snapshot()?.remainingMs ?? 0)}
        </strong>
        <Switch>
          <Match when={status() === "running"}>
            <button
              type="button"
              class="timer-toggle"
              aria-label="Pausar timer"
              title="Pausar timer"
              onClick={() => props.timer.pause()}
            >
              <span class="icon" data-icon="pause" />
            </button>
          </Match>
          <Match when={status() !== "running"}>
            <button
              type="button"
              class="timer-toggle"
              aria-label={status() === "paused" ? "Retomar timer" : "Iniciar timer"}
              title={status() === "paused" ? "Retomar timer" : "Iniciar timer"}
              onClick={() => props.timer.run()}
            >
              <span class="icon" data-icon="play_arrow" />
            </button>
          </Match>
        </Switch>
      </div>
      <Show
        when={status() !== "ready"}
        fallback={
          <div class="timer-adjust">
            <button
              type="button"
              aria-label="Menos um minuto"
              onClick={() => props.timer.adjust(-1)}
            >
              −1 min
            </button>
            <button type="button" aria-label="Mais um minuto" onClick={() => props.timer.adjust(1)}>
              +1 min
            </button>
          </div>
        }
      >
        <span class="timer-track" aria-hidden="true">
          <span class="timer-fill" style={{ transform: `scaleX(${fraction()})` }} />
        </span>
      </Show>
    </div>
  );
};
