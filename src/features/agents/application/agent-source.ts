import type { ActionId, Activity, ActivityId, SourceId } from "@shared/activity/activity";
import type { ActivityPublisher, Unsubscribe } from "@shared/activity/activity-publisher";
import { ObservableValue } from "@shared/state/observable-value";
import type { Clock } from "@shared/time/clock";
import type { Cancel, Scheduler } from "@shared/time/scheduler";

import { AGENT_NAMES, type AgentKind } from "../domain/agent-event";
import {
  type AgentSession,
  type AgentSessions,
  type AgentStatus,
  applyEvent,
  expire,
  visibleSessions,
} from "../domain/agent-session";
import { ago, duration } from "../domain/describe";
import type { AgentGateway } from "./agent-gateway";

export const AGENT_SOURCE_ID = "agents" as SourceId;

const OPEN = "open" as ActionId;
const COLLAPSE = "collapse" as ActionId;

const PRIORITY = { asking: 150, queued: 149, collapsed: 148, settled: 120, working: 40 };

export interface AgentRow {
  readonly key: string;
  readonly agent: AgentKind;
  readonly project: string;
  readonly status: AgentStatus;
  readonly canOpen: boolean;
}

export interface AgentSourceDeps {
  readonly publisher: ActivityPublisher;
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  readonly gateway: AgentGateway;
  readonly settledVisibleMs: number;
}

const idOf = (key: string): ActivityId => `agents:${key}` as ActivityId;
const keyOf = (id: ActivityId): string => id.slice("agents:".length);
const turnOf = (session: AgentSession): string => `${session.key}@${session.since}`;

export class AgentSource {
  private sessions: AgentSessions = new Map();
  private readonly rows = new ObservableValue<readonly AgentRow[]>([]);
  private readonly published = new Map<ActivityId, string>();
  private readonly dismissed = new Set<string>();
  private readonly subscriptions: Unsubscribe[] = [];
  private cancelTick: Cancel | null = null;
  private work: Promise<void> = Promise.resolve();

  constructor(private readonly deps: AgentSourceDeps) {}

  start(): Promise<void> {
    const { publisher, gateway } = this.deps;
    this.subscriptions.push(
      gateway.onArrived(() => void this.receive()),
      publisher.onActionInvoked(AGENT_SOURCE_ID, (id, action) => {
        if (action === OPEN) void this.open(keyOf(id));
        if (action === COLLAPSE) this.change(keyOf(id), { collapsed: true });
      }),
      publisher.onDismissed(AGENT_SOURCE_ID, (id) => {
        const session = this.sessions.get(keyOf(id));
        if (session) this.dismissed.add(turnOf(session));
        this.published.delete(id);
      }),
    );

    return this.receive();
  }

  subscribe(listener: (rows: readonly AgentRow[]) => void): Unsubscribe {
    return this.rows.subscribe(listener);
  }

  async open(key: string): Promise<void> {
    const window = this.sessions.get(key)?.window;
    if (window === null || window === undefined) return;

    if (!(await this.deps.gateway.focus(window))) this.change(key, { window: null });
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
    this.cancelTick?.();
  }

  private receive(): Promise<void> {
    this.work = this.work
      .then(async () => {
        const events = await this.deps.gateway.drain();
        for (const event of events.toSorted((a, b) => a.at - b.at)) {
          this.sessions = applyEvent(this.sessions, event);
        }
        this.publish();
      })
      .catch((error: unknown) => console.error("Falha ao ler os eventos dos agentes", error));

    return this.work;
  }

  private change(key: string, patch: Partial<AgentSession>): void {
    const session = this.sessions.get(key);
    if (!session) return;

    this.sessions = new Map(this.sessions).set(key, { ...session, ...patch });
    this.publish();
  }

  private publish(): void {
    const now = this.deps.clock.now();
    this.sessions = expire(this.sessions, now);
    const visible = visibleSessions(this.sessions);
    const activities = this.activities(visible, now);

    for (const id of this.published.keys()) {
      if (activities.some((activity) => activity.id === id)) continue;
      this.published.delete(id);
      this.deps.publisher.end(id);
    }
    for (const activity of activities) {
      const signature = JSON.stringify(activity);
      const previous = this.published.get(activity.id);
      if (previous === signature) continue;
      this.published.set(activity.id, signature);
      if (previous === undefined) this.deps.publisher.start(activity);
      else this.deps.publisher.update(activity);
    }

    this.emitRows(visible);
    this.scheduleTick();
  }

  private emitRows(visible: readonly AgentSession[]): void {
    const rows = visible.map(({ key, agent, project, status, window }) => ({
      key,
      agent,
      project,
      status,
      canOpen: window !== null,
    }));
    if (JSON.stringify(rows) !== JSON.stringify(this.rows.value)) this.rows.set(rows);
  }

  private scheduleTick(): void {
    this.cancelTick?.();
    if (this.sessions.size === 0) return;

    this.cancelTick = this.deps.scheduler.schedule(1000, () => this.publish());
  }

  private activities(visible: readonly AgentSession[], now: number): Activity[] {
    const requests = visible.filter((session) => session.status === "waiting");
    const asking = requests.find((session) => !session.collapsed);

    return visible
      .filter((session) => !this.hidden(session, now))
      .map((session) => {
        const position =
          session === requests[0] && requests.length > 1 ? `1 de ${requests.length}` : undefined;

        return this.activity(session, now, session === asking, position);
      });
  }

  private hidden(session: AgentSession, now: number): boolean {
    if (session.status !== "done" && session.status !== "failed") return false;

    return now - session.since >= this.deps.settledVisibleMs || this.dismissed.has(turnOf(session));
  }

  private activity(
    session: AgentSession,
    now: number,
    asking: boolean,
    position: string | undefined,
  ): Activity {
    const { agent, project, status, title, detail, window, collapsed } = session;
    const settled = status === "done" || status === "failed";
    const canOpen = window !== null;
    const attention = status === "waiting" && !collapsed;
    const elapsed = now - session.since;

    return {
      id: idOf(session.key),
      source: AGENT_SOURCE_ID,
      priority: this.priority(session, asking),
      dismissible: settled,
      content: {
        title: AGENT_NAMES[agent],
        subtitle: `${project} · ${title}`,
        icon: agent,
        tone: agent === "claude" ? "coral" : "teal",
        report: {
          origin: AGENT_NAMES[agent],
          context: project,
          state: status === "idle" ? "working" : status,
          title,
          detail,
          elapsed: status === "working" ? duration(elapsed) : ago(elapsed),
          attention,
          ...(position && { position }),
          ...(canOpen && { open: OPEN }),
          ...(attention && { collapse: COLLAPSE }),
        },
      },
      actions: [
        ...(canOpen ? [{ id: OPEN, label: "Abrir sessão" }] : []),
        ...(attention ? [{ id: COLLAPSE, label: "Recolher" }] : []),
      ],
    };
  }

  private priority(session: AgentSession, asking: boolean): number {
    if (session.status === "waiting") {
      if (asking) return PRIORITY.asking;

      return session.collapsed ? PRIORITY.collapsed : PRIORITY.queued;
    }

    return session.status === "working" ? PRIORITY.working : PRIORITY.settled;
  }
}
