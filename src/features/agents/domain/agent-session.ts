import { AGENT_NAMES, type AgentEvent, type AgentKind } from "./agent-event";
import { describeTool, firstLine } from "./describe";

export type AgentStatus = "idle" | "working" | "waiting" | "done" | "failed";

export interface AgentSession {
  readonly key: string;
  readonly agent: AgentKind;
  readonly project: string;
  readonly status: AgentStatus;
  readonly title: string;
  readonly detail: string;
  /** When the current status began. */
  readonly since: number;
  readonly turnStartedAt: number;
  readonly updatedAt: number;
  readonly window: number | null;
  /** The tool that is running or waiting for approval. */
  readonly tool: string | null;
  /** The person closed the large card of the current request. */
  readonly collapsed: boolean;
}

export type AgentSessions = ReadonlyMap<string, AgentSession>;

export const STALE_AFTER_MS = 30 * 60_000;
export const ABANDONED_AFTER_MS = 12 * 60 * 60_000;

const projectOf = (cwd: string): string => cwd.split(/[\\/]/).findLast(Boolean) ?? cwd;

const fresh = (event: AgentEvent): AgentSession => ({
  key: `${event.agent}:${event.sessionId}`,
  agent: event.agent,
  project: projectOf(event.cwd),
  status: "idle",
  title: "",
  detail: "",
  since: event.at,
  turnStartedAt: event.at,
  updatedAt: event.at,
  window: event.window,
  tool: null,
  collapsed: false,
});

const working = (
  session: AgentSession,
  event: AgentEvent,
  title: string,
  detail: string,
): AgentSession => ({
  ...session,
  status: "working",
  title,
  detail,
  since: session.turnStartedAt,
  tool: event.tool ?? null,
  collapsed: false,
});

const waiting = (
  session: AgentSession,
  event: AgentEvent,
  title: string,
  detail: string,
): AgentSession => {
  if (session.status === "waiting" && session.detail === detail) return session;

  return {
    ...session,
    status: "waiting",
    title,
    detail,
    since: event.at,
    tool: event.tool ?? null,
    collapsed: false,
  };
};

const settled = (
  session: AgentSession,
  event: AgentEvent,
  status: "done" | "failed",
  title: string,
  detail: string,
): AgentSession => ({
  ...session,
  status,
  title,
  detail,
  since: event.at,
  tool: null,
  collapsed: false,
});

const advance = (session: AgentSession, event: AgentEvent): AgentSession => {
  const tool = event.tool ?? "";

  switch (event.kind) {
    case "started":
    case "ended":
      return session;
    case "prompted":
      return working({ ...session, turnStartedAt: event.at }, event, "Trabalhando", "");
    case "toolStarted": {
      if (session.status === "waiting") return session;
      const text = describeTool(tool, event.input);

      return working(session, event, text.doing, text.detail);
    }
    case "toolEnded": {
      const answersAnother = session.status === "waiting" && session.tool !== event.tool;
      if (answersAnother) return session;
      const text = describeTool(tool, event.input);

      return working(session, event, text.doing, text.detail);
    }
    case "permission":
      return waiting(
        session,
        event,
        "Aguardando aprovação",
        `${AGENT_NAMES[session.agent]} pediu para ${describeTool(tool, event.input).ask}.`,
      );
    case "question":
      return waiting(
        session,
        event,
        "Pergunta",
        event.message ?? `${AGENT_NAMES[session.agent]} fez uma pergunta.`,
      );
    case "finished":
      return settled(session, event, "done", "Concluído", firstLine(event.message ?? ""));
    case "failed":
      return settled(session, event, "failed", "A tarefa falhou", "A API respondeu com erro.");
    case "interrupted":
      return { ...session, status: "idle", tool: null, since: event.at };
  }
};

export const applyEvent = (sessions: AgentSessions, event: AgentEvent): AgentSessions => {
  if (event.fromSubagent && event.kind !== "permission") return sessions;

  const next = new Map(sessions);
  const key = `${event.agent}:${event.sessionId}`;
  if (event.kind === "ended") {
    next.delete(key);

    return next;
  }

  const current = sessions.get(key) ?? fresh(event);
  next.set(key, {
    ...advance(current, event),
    updatedAt: Math.max(current.updatedAt, event.at),
    window: event.window ?? current.window,
  });

  return next;
};

export const expire = (sessions: AgentSessions, now: number): AgentSessions => {
  const alive = [...sessions].filter(([, session]) => {
    const limit = session.status === "waiting" ? ABANDONED_AFTER_MS : STALE_AFTER_MS;

    return now - session.updatedAt < limit;
  });

  return alive.length === sessions.size ? sessions : new Map(alive);
};

const URGENCY: Readonly<Record<AgentStatus, number>> = {
  waiting: 0,
  failed: 1,
  working: 2,
  done: 3,
  idle: 4,
};

/** Requests that are older come first; everything else shows the newest first. */
export const byUrgency = (a: AgentSession, b: AgentSession): number => {
  const rank = URGENCY[a.status] - URGENCY[b.status];
  if (rank !== 0) return rank;

  return a.status === "waiting" ? a.since - b.since : b.since - a.since;
};

export const visibleSessions = (sessions: AgentSessions): readonly AgentSession[] =>
  [...sessions.values()].filter((session) => session.status !== "idle").toSorted(byUrgency);
