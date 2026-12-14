import type { ActivityPublisher, Unsubscribe } from "@shared/activity/activity-publisher";
import type { Cancel, Scheduler } from "@shared/time/scheduler";

import type { PlaybackAction } from "../domain/media-session";
import {
  decide,
  INITIAL_NOW_PLAYING,
  MEDIA_SOURCE_ID,
  NOW_PLAYING_ID,
  type NowPlayingEffect,
  type NowPlayingInput,
  type NowPlayingState,
} from "../domain/now-playing";
import type { PlaybackGateway } from "./playback-gateway";

export interface NowPlayingSourceDeps {
  readonly playback: PlaybackGateway;
  readonly publisher: ActivityPublisher;
  readonly scheduler: Scheduler;
  readonly pauseTimeoutMs: number;
  readonly alertVisibleMs?: number;
}

export class NowPlayingSource {
  private state: NowPlayingState = INITIAL_NOW_PLAYING;
  private cancelPauseTimeout: Cancel | null = null;
  private cancelAlertTimeout: Cancel | null = null;
  private readonly subscriptions: Unsubscribe[] = [];

  constructor(private readonly deps: NowPlayingSourceDeps) {}

  async start(): Promise<void> {
    const { playback, publisher } = this.deps;
    let changed = false;

    this.subscriptions.push(
      playback.onChanged((session) => {
        changed = true;
        this.handle({ type: "sessionChanged", session });
      }),
      publisher.onDismissed(MEDIA_SOURCE_ID, () => this.handle({ type: "dismissed" })),
      publisher.onActionInvoked(MEDIA_SOURCE_ID, (_id, action) => {
        void this.control(action as string as PlaybackAction);
      }),
    );

    try {
      const session = await playback.current();
      if (!changed) this.handle({ type: "sessionChanged", session });
    } catch (error) {
      console.error("Falha ao ler a sessão de mídia atual", error);
    }
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
    this.cancelPauseTimeout?.();
    this.cancelAlertTimeout?.();
  }

  private async control(action: PlaybackAction): Promise<void> {
    const result = await this.deps.playback.control(action);
    if (result.ok) {
      this.handle({ type: "controlSucceeded" });

      return;
    }

    console.warn(`Comando "${action}" falhou: ${result.error.message}`);
    this.handle({ type: "controlFailed", action });
  }

  private handle(input: NowPlayingInput): void {
    const { state, effects } = decide(this.state, input);
    this.state = state;
    for (const effect of effects) this.apply(effect);
  }

  private apply(effect: NowPlayingEffect): void {
    const { publisher, scheduler, pauseTimeoutMs, alertVisibleMs = 8000 } = this.deps;

    switch (effect.type) {
      case "start":
        publisher.start(effect.activity);
        break;
      case "update":
        publisher.update(effect.activity);
        break;
      case "end":
        publisher.end(NOW_PLAYING_ID);
        break;
      case "schedulePauseTimeout":
        this.cancelPauseTimeout = scheduler.schedule(pauseTimeoutMs, () =>
          this.handle({ type: "pauseElapsed" }),
        );
        break;
      case "cancelPauseTimeout":
        this.cancelPauseTimeout?.();
        break;
      case "scheduleAlertTimeout":
        this.cancelAlertTimeout?.();
        this.cancelAlertTimeout = scheduler.schedule(alertVisibleMs, () =>
          this.handle({ type: "alertElapsed" }),
        );
        break;
      case "cancelAlertTimeout":
        this.cancelAlertTimeout?.();
        break;
    }
  }
}
