import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { ObservableValue } from "@shared/state/observable-value";

import {
  type AppKey,
  type AudioApp,
  type AudioSession,
  groupByApp,
  withMuted,
  withVolume,
} from "../domain/audio-app";
import type { AudioGateway } from "./audio-gateway";

export type MixerState =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | { readonly status: "ready"; readonly apps: readonly AudioApp[] };

interface Write {
  readonly volume?: number;
  readonly muted?: boolean;
}

export class MixerStore {
  private readonly state = new ObservableValue<MixerState>({ status: "loading" });
  private readonly pending = new Map<AppKey, Write>();
  private readonly sending = new Set<AppKey>();
  private subscription: Unsubscribe | null = null;
  private latest: readonly AudioSession[] = [];

  constructor(private readonly gateway: AudioGateway) {}

  subscribe(listener: (state: MixerState) => void): Unsubscribe {
    return this.state.subscribe(listener);
  }

  get current(): MixerState {
    return this.state.value;
  }

  async start(): Promise<void> {
    this.subscription ??= this.gateway.onChanged((sessions) => this.receive(sessions));
    await this.load();
  }

  async retry(): Promise<void> {
    this.state.set({ status: "loading" });
    await this.load();
  }

  dispose(): void {
    this.subscription?.();
    this.subscription = null;
  }

  setVolume(key: AppKey, volume: number): void {
    this.edit(
      key,
      (app) => withVolume(app, volume),
      (before, after) => ({ volume: after.volume, ...(before.muted && { muted: false }) }),
    );
  }

  toggleMuted(key: AppKey): void {
    this.edit(
      key,
      (app) => withMuted(app, !app.muted),
      (_before, after) => ({ muted: after.muted }),
    );
  }

  private async load(): Promise<void> {
    const result = await this.gateway.sessions();
    if (!result.ok) {
      console.warn(`Sem acesso às sessões de áudio: ${result.error.message}`);
      this.state.set({ status: "failed" });

      return;
    }

    this.receive(result.value);
  }

  private receive(sessions: readonly AudioSession[]): void {
    this.latest = sessions;
    const previous = this.state.value;
    const mine = previous.status === "ready" ? previous.apps : [];
    const apps = groupByApp(sessions).map((app) =>
      this.busy(app.key) ? (mine.find((candidate) => candidate.key === app.key) ?? app) : app,
    );

    for (const key of this.pending.keys()) {
      if (!apps.some((app) => app.key === key)) this.pending.delete(key);
    }

    this.state.set({ status: "ready", apps });
  }

  private busy(key: AppKey): boolean {
    return this.pending.has(key) || this.sending.has(key);
  }

  private edit(
    key: AppKey,
    change: (app: AudioApp) => AudioApp,
    write: (before: AudioApp, after: AudioApp) => Write,
  ): void {
    const state = this.state.value;
    if (state.status !== "ready") return;

    const app = state.apps.find((candidate) => candidate.key === key);
    if (!app) return;

    const next = change(app);
    this.state.set({
      status: "ready",
      apps: state.apps.map((candidate) => (candidate.key === key ? next : candidate)),
    });
    this.pending.set(key, { ...this.pending.get(key), ...write(app, next) });
    void this.flush(key);
  }

  private async flush(key: AppKey): Promise<void> {
    if (this.sending.has(key)) return;

    const write = this.pending.get(key);
    if (!write) return;

    this.pending.delete(key);
    this.sending.add(key);
    const failed = await this.send(key, write);
    this.sending.delete(key);

    if (this.pending.has(key)) {
      await this.flush(key);

      return;
    }

    if (failed) this.receive(this.latest);
  }

  private async send(key: AppKey, write: Write): Promise<boolean> {
    const results = await Promise.all([
      write.volume === undefined ? null : this.gateway.setVolume(key, write.volume),
      write.muted === undefined ? null : this.gateway.setMuted(key, write.muted),
    ]);
    const errors = results.filter((result) => result !== null && !result.ok);
    for (const error of errors) {
      if (!error.ok) console.warn(`Comando de áudio recusado: ${error.error.message}`);
    }

    return errors.length > 0;
  }
}
