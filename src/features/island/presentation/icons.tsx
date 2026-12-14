import type { IconName } from "@shared/activity/activity";

const ACTIVITY_ICONS: Record<IconName, string> = {
  music: "music_note",
  play: "play_arrow",
  pause: "pause",
  next: "skip_next",
  previous: "skip_previous",
  stop: "close",
  timer: "timer",
  claude: "claude",
  codex: "codex",
};

export const Icon = (props: { name: string; size?: number }) => (
  <span
    class="icon"
    data-icon={props.name}
    style={props.size ? { "--icon-size": `${props.size}px` } : undefined}
    aria-hidden="true"
  />
);

export const ActivityIcon = (props: { name: IconName; size?: number }) => (
  <Icon name={ACTIVITY_ICONS[props.name]} {...(props.size && { size: props.size })} />
);
