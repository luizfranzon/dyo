import type { Unsubscribe } from "@shared/activity/activity-publisher";

import type { AgentEvent } from "../domain/agent-event";

export interface AgentGateway {
  /** Takes the events that arrived since the last call. */
  drain(): Promise<readonly AgentEvent[]>;
  onArrived(listener: () => void): Unsubscribe;
  /** Brings a terminal to the front; false when it no longer exists. */
  focus(window: number): Promise<boolean>;
}
