export type AgentKind = "claude" | "codex";

export const AGENT_NAMES: Readonly<Record<AgentKind, string>> = {
  claude: "Claude",
  codex: "Codex",
};

export type AgentEventKind =
  | "started"
  | "prompted"
  | "toolStarted"
  | "permission"
  | "question"
  | "toolEnded"
  | "finished"
  | "failed"
  | "interrupted"
  | "ended";

export interface ToolInput {
  readonly command?: string;
  readonly path?: string;
  readonly description?: string;
}

export interface AgentEvent {
  readonly agent: AgentKind;
  readonly sessionId: string;
  readonly kind: AgentEventKind;
  readonly at: number;
  readonly cwd: string;
  /** The window of the terminal that runs the session. */
  readonly window: number | null;
  readonly fromSubagent: boolean;
  readonly tool?: string;
  readonly input?: ToolInput;
  /** The question asked, or the last message of the turn. */
  readonly message?: string;
}
