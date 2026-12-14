import type { ActivityContent } from "@shared/activity/activity";
import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";

type Progress = NonNullable<ActivityContent["progress"]>;

const formatTime = (ms: number): string => {
  const seconds = Math.max(Math.floor(ms / 1000), 0);

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

const createPosition = (progress: () => Progress, playing: () => boolean) => {
  const [now, setNow] = createSignal(performance.now());
  let receivedAt = performance.now();

  createEffect(
    on(
      () => progress().current,
      () => {
        receivedAt = performance.now();
        setNow(receivedAt);
      },
    ),
  );

  createEffect(() => {
    if (!playing()) return;

    const ticking = setInterval(() => setNow(performance.now()), 250);
    onCleanup(() => clearInterval(ticking));
  });

  return createMemo(() => {
    const { current, total } = progress();
    const elapsed = playing() ? now() - receivedAt : 0;

    return Math.min(current + elapsed, total);
  });
};

const Track = (props: { progress: Progress; playing: boolean }) => {
  const position = createPosition(
    () => props.progress,
    () => props.playing,
  );
  const fraction = () => (props.progress.total > 0 ? position() / props.progress.total : 0);

  return (
    <div class="timeline" classList={{ timed: props.progress.kind === "time" }}>
      <Show when={props.progress.kind === "time"}>
        <time class="elapsed">{formatTime(position())}</time>
      </Show>
      <span
        class="track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={props.progress.total}
        aria-valuenow={Math.round(position())}
      >
        <span class="fill" style={{ transform: `scaleX(${fraction()})` }} />
      </span>
      <Show when={props.progress.kind === "time"}>
        <time class="total">{formatTime(props.progress.total)}</time>
      </Show>
    </div>
  );
};

export const ProgressBar = (props: {
  progress: ActivityContent["progress"];
  playing?: boolean;
}) => (
  <Show when={props.progress}>
    {(progress) => <Track progress={progress()} playing={props.playing ?? false} />}
  </Show>
);
