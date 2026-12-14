import { formatTimeOfDay } from "@shared/time/format-time";

export const IdleBar = (props: { now: number }) => (
  <div class="idle">
    <time>{formatTimeOfDay(props.now)}</time>
  </div>
);
