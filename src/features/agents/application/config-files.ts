import type { AgentKind } from "../domain/agent-event";

/** The files where each agent keeps its hooks. */
export interface ConfigFiles {
  read(agent: AgentKind): Promise<string | null>;
  write(agent: AgentKind, contents: string): Promise<void>;
  /** The program the hooks call. */
  executable(): Promise<string>;
}
