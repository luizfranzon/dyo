import type { ActionId, Activity } from "@shared/activity/activity";
import { Index, type JSX, Match, Show, Switch } from "solid-js";
import { Transition } from "solid-transition-group";

import { Cover } from "./Cover";
import { ActivityIcon, Icon } from "./icons";
import { crossfade } from "./motion";
import { ProgressBar } from "./ProgressBar";
import { ReportCard } from "./ReportViews";
import { createTint, tintStyle } from "./tint";
import { Wave } from "./Wave";

export interface ActivityViewProps {
  readonly activity: Activity;
  readonly onAction: (action: ActionId) => void;
  readonly onDismiss: () => void;
  readonly pager?: JSX.Element;
}

const Loading = () => (
  <div class="player-state loading" aria-busy="true" aria-label="Carregando">
    <div class="head">
      <span class="skeleton cover large" />
      <span class="lines">
        <span class="skeleton line wide" />
        <span class="skeleton line" />
      </span>
    </div>
    <span class="skeleton rule" />
    <span class="spinner">
      <Icon name="progress_activity" size={24} />
    </span>
  </div>
);

export const ActivityView = (props: ActivityViewProps) => {
  const content = () => props.activity.content;
  const tint = createTint(
    () => content().artwork,
    () => content().tone,
  );
  const state = () => {
    if (content().alert) return "alert";

    if (content().report) return "report";

    return content().loading ? "loading" : "ready";
  };

  return (
    <div class="player" data-tone={content().tone} style={tintStyle(tint())}>
      <Transition {...crossfade(() => ({ enter: { scale: 0.98, blur: 3 } }))}>
        <Switch>
          <Match when={state() === "alert" && content().alert}>
            {(alert) => (
              <div class="player-state alert" role="alert">
                <p>
                  <Icon name="error" size={24} />
                  {alert().message}
                </p>
                <button type="button" class="link" onClick={() => props.onAction(alert().retry)}>
                  {alert().retryLabel}
                  <Icon name="refresh" />
                </button>
              </div>
            )}
          </Match>
          <Match when={state() === "loading"}>
            <Loading />
          </Match>
          <Match when={state() === "report" && content().report}>
            {(report) => (
              <ReportCard
                activity={props.activity}
                report={report()}
                onAction={props.onAction}
                pager={props.pager}
              />
            )}
          </Match>
          <Match when={state() === "ready"}>
            <div class="player-state ready">
              <div class="head">
                <Cover content={content()} size="large" />
                <div class="texts">
                  <span class="title" title={content().title}>
                    {content().title}
                  </span>
                  <Show when={content().subtitle}>
                    {(subtitle) => <span class="subtitle">{subtitle()}</span>}
                  </Show>
                </div>
                <span class="corner">
                  <Show when={content().playing}>
                    <Wave playing />
                  </Show>
                  <Show when={props.activity.dismissible}>
                    <button
                      type="button"
                      class="dismiss"
                      aria-label="Dispensar"
                      title="Dispensar"
                      onClick={() => props.onDismiss()}
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </Show>
                </span>
              </div>
              <ProgressBar progress={content().progress} playing={content().playing ?? false} />
              <div class="controls">
                {props.pager}
                <div class="actions">
                  <Index each={props.activity.actions}>
                    {(action) => (
                      <button
                        type="button"
                        classList={{ primary: action().primary ?? false }}
                        aria-label={action().label}
                        title={action().label}
                        onClick={() => props.onAction(action().id)}
                      >
                        <Show when={action().icon} fallback={action().label}>
                          {(icon) => (
                            <ActivityIcon name={icon()} size={action().primary ? 20 : 26} />
                          )}
                        </Show>
                      </button>
                    )}
                  </Index>
                </div>
              </div>
            </div>
          </Match>
        </Switch>
      </Transition>
    </div>
  );
};
