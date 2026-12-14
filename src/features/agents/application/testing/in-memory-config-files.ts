import type { AgentKind } from "../../domain/agent-event";
import type { ConfigFiles } from "../config-files";

export class InMemoryConfigFiles implements ConfigFiles {
  readonly written = new Map<AgentKind, string>();
  broken = false;

  constructor(private readonly contents: Partial<Record<AgentKind, string>> = {}) {}

  async read(agent: AgentKind): Promise<string | null> {
    if (this.broken) throw new Error("disco indisponível");

    return this.written.get(agent) ?? this.contents[agent] ?? null;
  }

  async write(agent: AgentKind, contents: string): Promise<void> {
    this.written.set(agent, contents);
  }

  async executable(): Promise<string> {
    return "C:/Dyo/dyo.exe";
  }
}
