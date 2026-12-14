import type { Unsubscribe } from "@shared/activity/activity-publisher";
import type { Result } from "@shared/kernel/result";

import type { MediaSession, PlaybackAction } from "../domain/media-session";

export interface PlaybackError {
  readonly type: "playbackRejected";
  readonly message: string;
}

export interface PlaybackGateway {
  current(): Promise<MediaSession | null>;
  onChanged(listener: (session: MediaSession | null) => void): Unsubscribe;
  control(action: PlaybackAction): Promise<Result<void, PlaybackError>>;
}
