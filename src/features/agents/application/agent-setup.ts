import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { ObservableValue } from "@shared/state/observable-value";

import type { AgentKind } from "../domain/agent-event";
import { install, isInstalled } from "../domain/integration";
import type { ConfigFiles } from "./config-files";

const AGENTS: readonly AgentKind[] = ["claude", "codex"];

export type SetupState = "checking" | "missing" | "ready" | "failed";

export class AgentSetup {
  private readonly state = new ObservableValue<SetupState>("checking");

  constructor(private readonly files: ConfigFiles) {}

  subscribe(listener: (state: SetupState) => void): Unsubscribe {
    return this.state.subscribe(listener);
  }

  async check(): Promise<void> {
    try {
      const executable = await this.files.executable();
      const installed = await Promise.all(
        AGENTS.map(async (agent) => isInstalled(await this.files.read(agent), agent, executable)),
      );
      this.state.set(installed.every(Boolean) ? "ready" : "missing");
    } catch (error) {
      console.error("Falha ao conferir a integração com os agentes", error);
      this.state.set("failed");
    }
  }

  async configure(): Promise<void> {
    try {
      const executable = await this.files.executable();
      for (const agent of AGENTS) {
        const next = install(await this.files.read(agent), agent, executable);
        if (!next.ok) {
          console.warn(`Configuração do ${agent} ilegível; nada foi alterado nela`);
          this.state.set("failed");

          return;
        }
        await this.files.write(agent, next.value);
      }
      this.state.set("ready");
    } catch (error) {
      console.error("Falha ao configurar a integração com os agentes", error);
      this.state.set("failed");
    }
  }
}
