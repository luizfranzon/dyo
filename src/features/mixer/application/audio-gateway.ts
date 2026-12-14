import type { Unsubscribe } from "@shared/activity/activity-publisher";
import type { Result } from "@shared/kernel/result";

import type { AppKey, AudioSession } from "../domain/audio-app";

export interface AudioError {
  readonly type: "audioUnavailable";
  readonly message: string;
}

export interface AudioGateway {
  sessions(): Promise<Result<readonly AudioSession[], AudioError>>;
  onChanged(listener: (sessions: readonly AudioSession[]) => void): Unsubscribe;
  setVolume(app: AppKey, volume: number): Promise<Result<void, AudioError>>;
  setMuted(app: AppKey, muted: boolean): Promise<Result<void, AudioError>>;
}
