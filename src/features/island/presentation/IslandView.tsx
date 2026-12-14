import { EXIT_S, stagger } from "@shared/ui/motion";
import {
  type Component,
  createMemo,
  from,
  type JSX,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from "solid-js";
import { Transition } from "solid-transition-group";

import {
  type IslandController,
  type IslandViewModel,
  SCREEN_SLIDE_MS,
} from "../application/island-controller";
import { ISLAND_TABS, type IslandTab } from "../domain/island-state";
import { CompactView } from "./CompactView";
import { Header } from "./Header";
import { IdleBar } from "./IdleBar";
import { IslandShape } from "./IslandShape";
import { crossfade, modeTransition } from "./motion";
import { AttentionView } from "./ReportViews";

import "./island.css";

export interface TabContentProps {
  readonly model: IslandViewModel;
  readonly tab: IslandTab;
}

export interface IslandViewProps {
  readonly controller: IslandController;
  readonly now: number;
  readonly tabContent: Component<TabContentProps>;
}

const PIECES = "[data-piece]";

const ModePane = (props: { children: JSX.Element }) => (
  <div class="mode-pane">
    {props.children}
    <div class="mode-veil" aria-hidden="true" />
  </div>
);

const TabPane = (props: {
  tab: IslandTab;
  children: Component<TabContentProps>;
  model: IslandViewModel;
  animatePieces: boolean;
}) => {
  let pane: HTMLDivElement;
  onMount(() => {
    if (props.animatePieces) {
      void stagger([...pane.querySelectorAll(PIECES)], {
        y: 8,
        blur: 2,
        delay: EXIT_S,
        step: 0.03,
      });
    }
  });

  return (
    <div
      ref={(node) => {
        pane = node;
      }}
      class="tab-pane"
      data-tab={props.tab}
    >
      <props.children model={props.model} tab={props.tab} />
    </div>
  );
};

const Expanded = (props: {
  model: IslandViewModel;
  controller: IslandController;
  tabContent: Component<TabContentProps>;
}) => {
  const travel = createMemo<{ index: number; direction: number }>(
    (previous) => {
      const index = ISLAND_TABS.indexOf(props.model.tab);

      return { index, direction: Math.sign(index - previous.index) };
    },
    { index: ISLAND_TABS.indexOf(props.model.tab), direction: 0 },
  );
  const tab = createMemo(() => props.model.tab);

  return (
    <div class="expanded" data-customizing={props.model.customizing}>
      <Header model={props.model} controller={props.controller} />
      <div class="tab-stage">
        <Transition
          {...crossfade(() => ({
            enter: { x: 18 * travel().direction, blur: 3 },
            exit: { x: -18 * travel().direction, blur: 3 },
          }))}
        >
          <Show when={tab()} keyed>
            {(current) => (
              <TabPane tab={current} model={props.model} animatePieces={travel().direction !== 0}>
                {props.tabContent}
              </TabPane>
            )}
          </Show>
        </Transition>
      </div>
    </div>
  );
};

export const IslandView = (props: IslandViewProps) => {
  const view = from<IslandViewModel>((set) =>
    props.controller.subscribe((next) => set(() => next)),
  );

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") props.controller.endCustomizing();
  };
  onMount(() => window.addEventListener("keydown", onKey));
  onCleanup(() => window.removeEventListener("keydown", onKey));

  return (
    <Show when={view()}>
      {(model) => (
        <div
          class="stage"
          data-edge={model().edge}
          data-alignment={model().alignment}
          data-concealed={model().concealed}
          inert={model().concealed}
          style={{ "--flare": `${model().flare}px`, "--screen-slide": `${SCREEN_SLIDE_MS}ms` }}
          onTransitionEnd={(event) => {
            if (event.propertyName === "translate" && model().concealed) {
              props.controller.hideAnimationEnded();
            }
          }}
        >
          <IslandShape
            model={model()}
            onPointerEnter={() => props.controller.pointerEntered()}
            onPointerLeave={() => props.controller.pointerLeft()}
            onClick={() => props.controller.clicked()}
            onResized={() => props.controller.transitionEnded()}
          >
            {(afterResize) => (
              <Transition
                mode="outin"
                {...modeTransition(afterResize, () => props.controller.usesStableViewport())}
              >
                <Switch
                  fallback={
                    <ModePane>
                      <IdleBar now={props.now} />
                    </ModePane>
                  }
                >
                  <Match when={model().attention && model().primary}>
                    {(activity) => (
                      <ModePane>
                        <Show when={activity().content.report}>
                          {(report) => (
                            <AttentionView
                              activity={activity()}
                              report={report()}
                              onAction={(action) =>
                                props.controller.invokeAction(activity().id, action)
                              }
                            />
                          )}
                        </Show>
                      </ModePane>
                    )}
                  </Match>
                  <Match when={model().mode === "compact" && model().primary}>
                    {(activity) => (
                      <ModePane>
                        <CompactView
                          activity={activity()}
                          secondary={model().secondary?.content}
                          onAction={(action) =>
                            props.controller.invokeAction(activity().id, action)
                          }
                        />
                      </ModePane>
                    )}
                  </Match>
                  <Match when={model().mode === "expanded"}>
                    <ModePane>
                      <Expanded
                        model={model()}
                        controller={props.controller}
                        tabContent={props.tabContent}
                      />
                    </ModePane>
                  </Match>
                </Switch>
              </Transition>
            )}
          </IslandShape>
        </div>
      )}
    </Show>
  );
};
