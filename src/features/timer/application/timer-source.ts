import type { ActionId, Activity, ActivityId, SourceId } from "@shared/activity/activity";
import type { ActivityPublisher, Unsubscribe } from "@shared/activity/activity-publisher";
import { ObservableValue } from "@shared/state/observable-value";
import type { Clock } from "@shared/time/clock";
import type { Cancel, Scheduler } from "@shared/time/scheduler";

import {
  adjustDuration,
  formatRemaining,
  pauseTimer,
  readyTimer,
  remainingMs,
  startTimer,
  type Timer,
} from "../domain/timer";

export const TIMER_SOURCE_ID = "timer" as SourceId;
const RUNNING_ID = "timer:running" as ActivityId;
const DONE_ID = "timer:done" as ActivityId;

const RUNNING_PRIORITY = 50;
const DONE_PRIORITY = 200;

export interface TimerNotice {
  readonly title: string;
  readonly body: string;
  readonly icon: "timer";
  readonly tone: "coral";
}

export interface TimerNotifier {
  notify(notice: TimerNotice): void;
}

export interface TimerSnapshot {
  readonly status: Timer["status"];
  readonly remaining: string;
  readonly remainingMs: number;
  readonly durationMs: number;
}

const minutesLabel = (ms: number): string => {
  const count = Math.round(ms / 60_000);

  return count === 1 ? "1 minuto" : `${count} minutos`;
};

export interface TimerSourceDeps {
  readonly publisher: ActivityPublisher;
  readonly scheduler: Scheduler;
  readonly clock: Clock;
  readonly notifier: TimerNotifier;
  readonly defaultDurationMs: number;
  readonly doneVisibleMs: number;
}

const actions = (running: boolean): Activity["actions"] => [
  running
    ? { id: "pause" as ActionId, label: "Pausar timer", icon: "pause", primary: true }
    : { id: "resume" as ActionId, label: "Retomar timer", icon: "play", primary: true },
  { id: "cancel" as ActionId, label: "Cancelar timer", icon: "stop" },
];

export class TimerSource {
  private timer: Timer;
  private readonly state: ObservableValue<TimerSnapshot>;
  private cancelTick: Cancel | null = null;
  private cancelDone: Cancel | null = null;
  private readonly subscriptions: Unsubscribe[] = [];

  constructor(private readonly deps: TimerSourceDeps) {
    this.timer = readyTimer(deps.defaultDurationMs);
    this.state = new ObservableValue(this.snapshot());
  }

  start(): void {
    this.subscriptions.push(
      this.deps.publisher.onActionInvoked(TIMER_SOURCE_ID, (_id, action) => {
        if (action === "pause") this.pause();
        if (action === "resume") this.run();
        if (action === "cancel") this.cancel();
      }),
    );
  }

  subscribe(listener: (timer: TimerSnapshot) => void): Unsubscribe {
    return this.state.subscribe(listener);
  }

  adjust(minutes: number): void {
    this.timer = adjustDuration(this.timer, minutes);
    this.emit();
  }

  run(): void {
    if (this.timer.status === "running") return;

    const resuming = this.timer.status === "paused";
    this.timer = startTimer(this.timer, this.deps.clock.now());
    this.cancelDone?.();
    this.deps.publisher.end(DONE_ID);

    if (resuming) this.deps.publisher.update(this.activity());
    else this.deps.publisher.start(this.activity());

    this.emit();
    this.scheduleTick();
  }

  pause(): void {
    if (this.timer.status !== "running") return;

    this.cancelTick?.();
    this.timer = pauseTimer(this.timer, this.deps.clock.now());
    this.deps.publisher.update(this.activity());
    this.emit();
  }

  cancel(): void {
    if (this.timer.status === "ready") return;

    this.reset();
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
    this.cancelTick?.();
    this.cancelDone?.();
  }

  private reset(): void {
    this.cancelTick?.();
    this.timer = readyTimer(this.timer.durationMs);
    this.deps.publisher.end(RUNNING_ID);
    this.emit();
  }

  private scheduleTick(): void {
    this.cancelTick?.();
    const left = remainingMs(this.timer, this.deps.clock.now());
    this.cancelTick = this.deps.scheduler.schedule(left % 1000 || 1000, () => this.tick());
  }

  private tick(): void {
    if (remainingMs(this.timer, this.deps.clock.now()) > 0) {
      this.deps.publisher.update(this.activity());
      this.emit();
      this.scheduleTick();

      return;
    }

    const { durationMs } = this.timer;
    this.reset();
    this.announce(durationMs);
  }

  private announce(durationMs: number): void {
    const { publisher, scheduler, notifier, doneVisibleMs } = this.deps;
    const title = "Tempo esgotado";
    const body = `Seu timer de ${minutesLabel(durationMs)} terminou.`;

    notifier.notify({ title, body, icon: "timer", tone: "coral" });
    publisher.start({
      id: DONE_ID,
      source: TIMER_SOURCE_ID,
      priority: DONE_PRIORITY,
      dismissible: true,
      content: { title, subtitle: body, icon: "timer", tone: "coral" },
      actions: [],
    });
    this.cancelDone = scheduler.schedule(doneVisibleMs, () => publisher.end(DONE_ID));
  }

  private activity(): Activity {
    const { remaining, status } = this.snapshot();
    const running = status === "running";

    return {
      id: RUNNING_ID,
      source: TIMER_SOURCE_ID,
      priority: RUNNING_PRIORITY,
      dismissible: false,
      content: {
        title: "Timer",
        subtitle: remaining,
        badge: remaining,
        icon: "timer",
        tone: "coral",
        ...(!running && { status: "Pausado" }),
      },
      actions: actions(running),
    };
  }

  private snapshot(): TimerSnapshot {
    const left = remainingMs(this.timer, this.deps.clock.now());

    return {
      status: this.timer.status,
      remaining: formatRemaining(left),
      remainingMs: left,
      durationMs: this.timer.durationMs,
    };
  }

  private emit(): void {
    this.state.set(this.snapshot());
  }
}
