import type { ActivityContent } from "@shared/activity/activity";
import { Show } from "solid-js";

import { ActivityIcon, Icon } from "./icons";

export const Cover = (props: { content: ActivityContent; size: "small" | "large" }) => (
  <Show
    when={props.content.artwork}
    fallback={
      <span class="cover tile" classList={{ large: props.size === "large" }} aria-hidden="true">
        <Show when={props.content.icon} fallback={<Icon name="music_note" />}>
          {(icon) => <ActivityIcon name={icon()} />}
        </Show>
      </span>
    }
  >
    {(artwork) => (
      <img
        class="cover"
        classList={{ large: props.size === "large" }}
        src={artwork()}
        alt=""
        draggable={false}
      />
    )}
  </Show>
);
