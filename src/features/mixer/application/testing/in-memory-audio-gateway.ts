import { err, ok, type Result } from "@shared/kernel/result";

import type { AppKey, AudioSession } from "../../domain/audio-app";
import type { AudioError, AudioGateway } from "../audio-gateway";

const refused = (): Result<never, AudioError> =>
  err({ type: "audioUnavailable", message: "recusado" });

export class InMemoryAudioGateway implements AudioGateway {
  readonly commands: string[] = [];
  failing = false;
  rejects = false;
  holding = false;
  private held: (() => void)[] = [];
  private readonly listeners = new Set<(sessions: readonly AudioSession[]) => void>();

  constructor(private list: readonly AudioSession[] = []) {}

  async sessions(): Promise<Result<readonly AudioSession[], AudioError>> {
    return this.failing ? refused() : ok(this.list);
  }

  onChanged(listener: (sessions: readonly AudioSession[]) => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  setVolume(app: AppKey, volume: number): Promise<Result<void, AudioError>> {
    return this.command(`${app} volume ${volume}`);
  }

  setMuted(app: AppKey, muted: boolean): Promise<Result<void, AudioError>> {
    return this.command(`${app} ${muted ? "mudo" : "som"}`);
  }

  change(list: readonly AudioSession[]): void {
    this.list = list;
    for (const listener of this.listeners) listener(list);
  }

  release(): void {
    for (const resolve of this.held.splice(0)) resolve();
  }

  private command(description: string): Promise<Result<void, AudioError>> {
    this.commands.push(description);
    const result = this.rejects ? refused() : ok(undefined);
    if (!this.holding) return Promise.resolve(result);

    return new Promise((resolve) => {
      this.held.push(() => resolve(result));
    });
  }
}
