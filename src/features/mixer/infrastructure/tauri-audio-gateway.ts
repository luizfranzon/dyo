import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { err, ok, type Result } from "@shared/kernel/result";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import * as v from "valibot";

import type { AudioError, AudioGateway } from "../application/audio-gateway";
import type { AppKey, AudioSession } from "../domain/audio-app";

const sessionsSchema = v.array(
  v.object({
    app: v.pipe(v.string(), v.minLength(1)),
    name: v.string(),
    volume: v.pipe(v.number(), v.minValue(0), v.maxValue(1)),
    muted: v.boolean(),
  }),
);

const parse = (payload: unknown): AudioSession[] | undefined => {
  const result = v.safeParse(sessionsSchema, payload);
  if (result.success) {
    return result.output.map((session) => ({ ...session, app: session.app as AppKey }));
  }

  console.error("Sessões de áudio inválidas", v.flatten(result.issues));

  return undefined;
};

const failure = (error: unknown): Result<never, AudioError> =>
  err({ type: "audioUnavailable", message: String(error) });

export class TauriAudioGateway implements AudioGateway {
  async sessions(): Promise<Result<readonly AudioSession[], AudioError>> {
    try {
      const sessions = parse(await invoke("audio_sessions"));

      return sessions ? ok(sessions) : failure("resposta inválida da ponte");
    } catch (error) {
      return failure(error);
    }
  }

  onChanged(listener: (sessions: readonly AudioSession[]) => void): Unsubscribe {
    const registration = listen("audio://sessions", ({ payload }) => {
      const sessions = parse(payload);
      if (sessions) listener(sessions);
    });

    return () => {
      void registration.then((unlisten) => unlisten());
    };
  }

  async setVolume(app: AppKey, volume: number): Promise<Result<void, AudioError>> {
    try {
      await invoke("audio_set_volume", { app, volume });

      return ok(undefined);
    } catch (error) {
      return failure(error);
    }
  }

  async setMuted(app: AppKey, muted: boolean): Promise<Result<void, AudioError>> {
    try {
      await invoke("audio_set_muted", { app, muted });

      return ok(undefined);
    } catch (error) {
      return failure(error);
    }
  }
}
