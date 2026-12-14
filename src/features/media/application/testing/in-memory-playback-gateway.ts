import { err, ok, type Result } from "@shared/kernel/result";

import type { MediaSession, PlaybackAction } from "../../domain/media-session";
import type { PlaybackError, PlaybackGateway } from "../playback-gateway";

export class InMemoryPlaybackGateway implements PlaybackGateway {
  readonly controls: PlaybackAction[] = [];
  rejects = false;
  private readonly listeners = new Set<(session: MediaSession | null) => void>();

  constructor(private session: MediaSession | null = null) {}

  async current(): Promise<MediaSession | null> {
    return this.session;
  }

  onChanged(listener: (session: MediaSession | null) => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  async control(action: PlaybackAction): Promise<Result<void, PlaybackError>> {
    this.controls.push(action);

    return this.rejects ? err({ type: "playbackRejected", message: "recusado" }) : ok(undefined);
  }

  change(session: MediaSession | null): void {
    this.session = session;
    for (const listener of this.listeners) listener(session);
  }
}
