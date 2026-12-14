import type { Result } from "@shared/kernel/result";

import type { UsageReading } from "../domain/usage";

export interface UsageError {
  readonly type: "disconnected" | "unavailable";
  readonly message: string;
}

export interface UsageGateway {
  /** The last reading the Claude status line left behind, if any. */
  claude(): Promise<UsageReading | null>;
  codex(): Promise<Result<UsageReading, UsageError>>;
  connectCodex(): Promise<void>;
}
