import type { AgentEvent, AgentEventKind } from "../agent-event";

export const anEvent = (kind: AgentEventKind, overrides: Partial<AgentEvent> = {}): AgentEvent => ({
  agent: "claude",
  sessionId: "s1",
  kind,
  at: 0,
  cwd: "C:\\work\\dyo",
  window: 7,
  fromSubagent: false,
  ...overrides,
});
