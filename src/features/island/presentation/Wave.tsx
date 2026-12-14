import { Index } from "solid-js";

const BARS = [9, 19, 13, 23, 15, 7];

export const Wave = (props: { playing: boolean; size?: "small" }) => (
  <span
    class="wave"
    classList={{ playing: props.playing, small: props.size === "small" }}
    aria-hidden="true"
  >
    <Index each={BARS}>
      {(height, index) => <i style={{ "--bar": `${height()}px`, "--index": index }} />}
    </Index>
  </span>
);
