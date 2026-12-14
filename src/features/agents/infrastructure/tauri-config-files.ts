import { invoke } from "@tauri-apps/api/core";

import type { ConfigFiles } from "../application/config-files";
import type { AgentKind } from "../domain/agent-event";

const TARGETS: Readonly<Record<AgentKind, string>> = {
  claude: "claudeSettings",
  codex: "codexHooks",
};

export class TauriConfigFiles implements ConfigFiles {
  async read(agent: AgentKind): Promise<string | null> {
    return invoke("agent_config_read", { target: TARGETS[agent] });
  }

  async write(agent: AgentKind, contents: string): Promise<void> {
    await invoke("agent_config_write", { target: TARGETS[agent], contents });
  }

  async executable(): Promise<string> {
    return invoke("agent_executable");
  }
}
