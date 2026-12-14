import { spring } from "@shared/ui/motion";
import { animate } from "motion";
import { createEffect, For, on, Show } from "solid-js";

import type { IslandController, IslandViewModel } from "../application/island-controller";
import { ISLAND_TABS, type IslandTab, isCustomizable } from "../domain/island-state";
import { Icon } from "./icons";

const TABS: Readonly<Record<IslandTab, { label: string; icon: string }>> = {
  home: { label: "Home", icon: "home" },
  mixer: { label: "Mixer de som", icon: "equalizer" },
  widgets: { label: "Widgets", icon: "grid_view" },
  notifications: { label: "Notificações", icon: "notifications" },
};

const TAB_STEP = 31;

export const Header = (props: { model: IslandViewModel; controller: IslandController }) => {
  let indicator: HTMLSpanElement;
  const index = () => ISLAND_TABS.indexOf(props.model.tab);

  createEffect(
    on(index, (to, from) => {
      void (from === undefined
        ? animate(indicator, { x: to * TAB_STEP }, { duration: 0 })
        : spring(indicator, { x: to * TAB_STEP }));
    }),
  );

  return (
    <nav class="topbar">
      <div class="tabs" role="tablist" aria-label="Abas">
        <span
          ref={(node) => {
            indicator = node;
          }}
          class="tab-indicator"
          aria-hidden="true"
        />
        <For each={ISLAND_TABS}>
          {(tab) => (
            <button
              type="button"
              role="tab"
              aria-label={TABS[tab].label}
              title={TABS[tab].label}
              aria-selected={props.model.tab === tab}
              onClick={() => props.controller.selectTab(tab)}
            >
              <Icon name={TABS[tab].icon} size={18} />
            </button>
          )}
        </For>
      </div>
      <Show when={props.model.tab === "mixer"}>
        <span class="tab-title">{TABS.mixer.label}</span>
      </Show>
      <span class="spacer" />
      <Show when={isCustomizable(props.model.tab) && !props.model.customizing}>
        <button
          type="button"
          class="chrome"
          aria-label="Personalizar"
          title="Personalizar"
          onClick={() => props.controller.startCustomizing()}
        >
          <Icon name="tune" size={18} />
        </button>
      </Show>
    </nav>
  );
};
