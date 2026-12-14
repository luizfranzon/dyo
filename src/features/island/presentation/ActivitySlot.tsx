import { createMemo, createSignal, Show } from "solid-js";
import { Transition } from "solid-transition-group";

import type { IslandController, IslandViewModel } from "../application/island-controller";
import { ActivityView } from "./ActivityView";
import { Icon } from "./icons";
import { crossfade } from "./motion";

export const ActivitySlot = (props: { model: IslandViewModel; controller: IslandController }) => {
  const [direction, setDirection] = createSignal<1 | -1>(1);
  const featuredId = createMemo(() => props.model.featured?.id);
  const step = (delta: 1 | -1) => {
    setDirection(delta);
    props.controller.stepFeatured(delta);
  };

  const pager = () => (
    <Show when={props.model.activityCount > 1}>
      <div class="pager">
        <button type="button" aria-label="Activity anterior" onClick={() => step(-1)}>
          <Icon name="chevron_left" size={18} />
        </button>
        <span class="position">
          {props.model.featuredIndex + 1}/{props.model.activityCount}
        </span>
        <button type="button" aria-label="Próxima Activity" onClick={() => step(1)}>
          <Icon name="chevron_right" size={18} />
        </button>
      </div>
    </Show>
  );

  return (
    <div class="activity-slot">
      <Transition
        {...crossfade(() => ({
          enter: { x: 24 * direction(), blur: 4 },
          exit: { x: -24 * direction(), blur: 4 },
        }))}
      >
        <Show
          when={featuredId()}
          keyed
          fallback={
            <div class="slot-empty">
              <Icon name="music_note" size={24} />
              <span>Nada acontecendo</span>
            </div>
          }
        >
          {(id) => {
            let last = props.model.featured!;
            const activity = () => {
              const featured = props.model.featured;
              if (featured?.id === id) last = featured;

              return last;
            };

            return (
              <ActivityView
                activity={activity()}
                pager={pager()}
                onAction={(action) => props.controller.invokeAction(id, action)}
                onDismiss={() => props.controller.dismiss(id)}
              />
            );
          }}
        </Show>
      </Transition>
    </div>
  );
};
