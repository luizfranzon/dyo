import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { err, ok, type Result } from "@shared/kernel/result";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import * as v from "valibot";

import type { PlaybackError, PlaybackGateway } from "../application/playback-gateway";
import type { MediaSession, PlaybackAction } from "../domain/media-session";
import { snapshotSchema } from "./media-session.schema";

const parse = (payload: unknown): MediaSession | null | undefined => {
  const result = v.safeParse(snapshotSchema, payload);
  if (result.success) return result.output;

  console.error("Snapshot de mídia inválido", v.flatten(result.issues));

  return undefined;
};

export class TauriPlaybackGateway implements PlaybackGateway {
  private listening: Promise<unknown> = Promise.resolve();

  async current(): Promise<MediaSession | null> {
    await this.listening;

    return parse(await invoke("media_snapshot")) ?? null;
  }

  onChanged(listener: (session: MediaSession | null) => void): Unsubscribe {
    const registration = listen("media://snapshot", ({ payload }) => {
      const session = parse(payload);
      if (session !== undefined) listener(session);
    });
    this.listening = registration;

    return () => {
      void registration.then((unlisten) => unlisten());
    };
  }

  async control(action: PlaybackAction): Promise<Result<void, PlaybackError>> {
    try {
      await invoke("media_control", { action });

      return ok(undefined);
    } catch (error) {
      return err({ type: "playbackRejected", message: String(error) });
    }
  }
}
