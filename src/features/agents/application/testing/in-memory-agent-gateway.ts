import type { AgentEvent } from "../../domain/agent-event";
import type { AgentGateway } from "../agent-gateway";

export class InMemoryAgentGateway implements AgentGateway {
  readonly focused: number[] = [];
  closedWindows = new Set<number>();
  private queue: AgentEvent[] = [];
  private readonly listeners = new Set<() => void>();

  async drain(): Promise<readonly AgentEvent[]> {
    return this.queue.splice(0);
  }

  onArrived(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  async focus(window: number): Promise<boolean> {
    if (this.closedWindows.has(window)) return false;
    this.focused.push(window);

    return true;
  }

  arrive(...events: AgentEvent[]): void {
    this.queue.push(...events);
    for (const listener of this.listeners) listener();
  }
}
