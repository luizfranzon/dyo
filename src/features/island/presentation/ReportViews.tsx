import type { ActionId, Activity, ActivityReport } from "@shared/activity/activity";
import { type JSX, Show } from "solid-js";

import { ActivityIcon, Icon } from "./icons";

const STATE_ICONS: Record<ActivityReport["state"], string> = {
  waiting: "pending",
  working: "progress_activity",
  done: "check_circle",
  failed: "error",
};

interface ReportProps {
  readonly activity: Activity;
  readonly report: ActivityReport;
  readonly onAction: (action: ActionId) => void;
}

/** A button inside the Island that must not also expand it. */
const act = (event: MouseEvent, onAction: ReportProps["onAction"], action: ActionId) => {
  event.stopPropagation();
  onAction(action);
};

const Logo = (props: { activity: Activity; size: number }) => (
  <span class="report-logo">
    <Show when={props.activity.content.icon}>
      {(icon) => <ActivityIcon name={icon()} size={props.size} />}
    </Show>
  </span>
);

const Footer = (props: ReportProps & { children?: JSX.Element }) => (
  <div class="report-footer">
    <span class="report-time">
      <Icon name={STATE_ICONS[props.report.state]} size={17} />
      {props.report.elapsed}
    </span>
    {props.children}
    <Show when={props.report.open}>
      {(open) => (
        <button
          type="button"
          class="link report-open"
          onClick={(event) => act(event, props.onAction, open())}
        >
          Abrir sessão
          <Icon name="arrow_outward" size={16} />
        </button>
      )}
    </Show>
  </div>
);

/** The card in the Activity Slot. */
export const ReportCard = (props: ReportProps & { pager?: JSX.Element }) => (
  <div
    class="player-state report"
    data-tone={props.activity.content.tone}
    data-state={props.report.state}
  >
    <div class="report-head">
      <Logo activity={props.activity} size={19} />
      <strong>{props.report.origin}</strong>
      <span class="report-context" title={props.report.context}>
        {props.report.context}
      </span>
    </div>
    <span class="report-title">{props.report.title}</span>
    <span class="report-detail" title={props.report.detail}>
      {props.report.detail}
    </span>
    <Footer activity={props.activity} report={props.report} onAction={props.onAction}>
      {props.pager}
    </Footer>
  </div>
);

/** The larger Compact of a request that waits for the person. */
export const AttentionView = (props: ReportProps) => (
  <div class="attention" data-tone={props.activity.content.tone} data-state={props.report.state}>
    <div class="report-head">
      <Logo activity={props.activity} size={18} />
      <strong>{props.report.origin}</strong>
      <span class="report-context" title={props.report.context}>
        {props.report.context}
      </span>
      <Show when={props.report.collapse}>
        {(collapse) => (
          <button
            type="button"
            class="attention-close"
            aria-label="Recolher"
            title="Recolher"
            onClick={(event) => act(event, props.onAction, collapse())}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </Show>
    </div>
    <p class="attention-message" role="alert" title={props.report.detail}>
      {props.report.detail}
    </p>
    <Footer activity={props.activity} report={props.report} onAction={props.onAction}>
      <Show when={props.report.position}>
        {(position) => <span class="report-position">{position()}</span>}
      </Show>
    </Footer>
  </div>
);

/** The small Compact of an Activity that reports. */
export const ReportBar = (props: ReportProps) => (
  <>
    <span class="report-logo" data-tone={props.activity.content.tone}>
      <Show when={props.activity.content.icon}>
        {(icon) => <ActivityIcon name={icon()} size={19} />}
      </Show>
    </span>
    <span class="title">{props.report.origin}</span>
    <span class="report-line" data-state={props.report.state}>
      {props.report.context} · {props.report.title}
    </span>
    <span class="spacer" />
    <Show when={props.report.open}>
      {(open) => (
        <button
          type="button"
          class="report-jump"
          aria-label="Abrir sessão"
          title="Abrir sessão"
          onClick={(event) => act(event, props.onAction, open())}
        >
          <Icon name="arrow_outward" size={17} />
        </button>
      )}
    </Show>
  </>
);
