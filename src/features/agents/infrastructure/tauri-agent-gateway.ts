import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import type { AgentGateway } from "../application/agent-gateway";
import type { AgentEvent } from "../domain/agent-event";
import { parseAgentEvent } from "./agent-event.schema";

export class TauriAgentGateway implements AgentGateway {
  private listening: Promise<unknown> = Promise.resolve();

  async drain(): Promise<readonly AgentEvent[]> {
    await this.listening;
    const raw = await invoke<string[]>("agent_events_drain");

    return raw.flatMap((envelope) => parseAgentEvent(envelope) ?? []);
  }

  onArrived(listener: () => void): Unsubscribe {
    const registration = listen("agents://inbox", () => listener());
    this.listening = registration;

    return () => {
      void registration.then((unlisten) => unlisten());
    };
  }

  async focus(window: number): Promise<boolean> {
    return (await invoke("agent_focus", { window })) === true;
  }
}
