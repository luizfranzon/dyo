import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { ObservableValue } from "@shared/state/observable-value";
import type { Cancel, Scheduler } from "@shared/time/scheduler";

import { fromReading, type Provider, type Usage } from "../domain/usage";
import type { UsageGateway } from "./usage-gateway";

export type UsageState = Readonly<Record<Provider, Usage>>;

const SIGNING_IN_EVERY_MS = 30_000;

export interface UsageStoreDeps {
  readonly gateway: UsageGateway;
  readonly scheduler: Scheduler;
  readonly claudeEveryMs: number;
  readonly codexEveryMs: number;
}

export class UsageStore {
  private readonly state = new ObservableValue<UsageState>({
    claude: { status: "loading" },
    codex: { status: "loading" },
  });
  private readonly timers = new Map<Provider, Cancel>();
  private started = false;

  constructor(private readonly deps: UsageStoreDeps) {}

  /** Reading starts with the first widget that asks, so an unused one costs nothing. */
  subscribe(listener: (state: UsageState) => void): Unsubscribe {
    if (!this.started) {
      this.started = true;
      void this.read("claude");
      void this.read("codex");
    }

    return this.state.subscribe(listener);
  }

  async retry(provider: Provider): Promise<void> {
    this.set(provider, { status: "loading" });
    await this.read(provider);
  }

  async connectCodex(): Promise<void> {
    try {
      await this.deps.gateway.connectCodex();
    } catch (error) {
      console.warn("Não foi possível abrir o login do Codex", error);
    }
  }

  dispose(): void {
    for (const cancel of this.timers.values()) cancel();
    this.timers.clear();
  }

  private async read(provider: Provider): Promise<void> {
    const { scheduler, claudeEveryMs, codexEveryMs } = this.deps;
    this.timers.get(provider)?.();
    this.set(provider, await this.fetch(provider));
    this.timers.get(provider)?.();
    // A disconnected account may be signing in right now.
    const waiting = this.state.value[provider].status === "disconnected";
    const delay = provider === "claude" ? claudeEveryMs : codexEveryMs;
    this.timers.set(
      provider,
      scheduler.schedule(waiting ? Math.min(delay, SIGNING_IN_EVERY_MS) : delay, () => {
        void this.read(provider);
      }),
    );
  }

  private async fetch(provider: Provider): Promise<Usage> {
    try {
      if (provider === "claude") {
        const reading = await this.deps.gateway.claude();

        return reading ? fromReading(reading) : { status: "noData" };
      }

      const result = await this.deps.gateway.codex();
      if (result.ok) return fromReading(result.value);

      console.warn(`Sem o uso do Codex: ${result.error.message}`);

      return { status: result.error.type === "disconnected" ? "disconnected" : "failed" };
    } catch (error) {
      console.warn("Falha ao ler o uso", error);

      return { status: "failed" };
    }
  }

  private set(provider: Provider, usage: Usage): void {
    this.state.set({ ...this.state.value, [provider]: usage });
  }
}
