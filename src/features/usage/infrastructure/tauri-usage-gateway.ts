import { err, type Result } from "@shared/kernel/result";
import { invoke } from "@tauri-apps/api/core";

import type { UsageError, UsageGateway } from "../application/usage-gateway";
import type { UsageReading } from "../domain/usage";
import { parseClaudeStatus, parseCodexLimits } from "./usage.schema";

export class TauriUsageGateway implements UsageGateway {
  async claude(): Promise<UsageReading | null> {
    const raw = await invoke<string | null>("claude_status");

    return raw === null ? null : parseClaudeStatus(raw);
  }

  async codex(): Promise<Result<UsageReading, UsageError>> {
    try {
      return parseCodexLimits(await invoke<string>("codex_rate_limits"), Date.now());
    } catch (error) {
      return err({ type: "unavailable", message: String(error) });
    }
  }

  async connectCodex(): Promise<void> {
    await invoke("codex_login");
  }
}
