import type { ActionId, Activity, ActivityContent } from "@shared/activity/activity";
import { Show } from "solid-js";

import { Cover } from "./Cover";
import { ActivityIcon } from "./icons";
import { ReportBar } from "./ReportViews";
import { createTint, tintStyle } from "./tint";
import { Wave } from "./Wave";

export const CompactView = (props: {
  activity: Activity;
  secondary: ActivityContent | undefined;
  onAction: (action: ActionId) => void;
}) => {
  const content = () => props.activity.content;
  const tint = createTint(
    () => content().artwork,
    () => content().tone,
  );

  return (
    <div class="compact" style={tintStyle(tint())}>
      <Show
        when={content().report}
        fallback={
          <>
            <Cover content={content()} size="small" />
            <span class="title">{content().title}</span>
            <Show when={content().subtitle}>
              {(subtitle) => <span class="subtitle">{subtitle()}</span>}
            </Show>
            <span class="spacer" />
            <Show when={content().playing}>
              <Wave playing size="small" />
            </Show>
          </>
        }
      >
        {(report) => (
          <ReportBar activity={props.activity} report={report()} onAction={props.onAction} />
        )}
      </Show>
      <Show when={props.secondary}>
        {(secondary) => (
          <span class="secondary" data-tone={secondary().tone} title={secondary().title}>
            <span class="divider" aria-hidden="true" />
            <Show when={secondary().icon}>
              {(icon) => <ActivityIcon name={icon()} size={16} />}
            </Show>
            <Show when={secondary().badge}>{(badge) => <span class="badge">{badge()}</span>}</Show>
          </span>
        )}
      </Show>
    </div>
  );
};
