import { err, ok, type Result } from "@shared/kernel/result";

import type { UsageReading } from "../../domain/usage";
import type { UsageError, UsageGateway } from "../usage-gateway";

export class InMemoryUsageGateway implements UsageGateway {
  claudeReading: UsageReading | null = null;
  codexResult: Result<UsageReading, UsageError> = err({
    type: "disconnected",
    message: "sem login",
  });
  logins = 0;
  codexReads = 0;

  async claude(): Promise<UsageReading | null> {
    return this.claudeReading;
  }

  async codex(): Promise<Result<UsageReading, UsageError>> {
    this.codexReads++;

    return this.codexResult;
  }

  async connectCodex(): Promise<void> {
    this.logins++;
  }

  answer(reading: UsageReading): void {
    this.codexResult = ok(reading);
  }
}
