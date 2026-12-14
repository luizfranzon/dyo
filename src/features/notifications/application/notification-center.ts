import { ObservableValue } from "@shared/state/observable-value";
import type { Clock } from "@shared/time/clock";

export type NotificationTone = "coral" | "violet" | "accent";

export interface NotificationInput {
  readonly title: string;
  readonly body?: string;
  readonly icon?: string;
  readonly tone?: NotificationTone;
}

export interface Notification extends NotificationInput {
  readonly id: number;
  readonly at: number;
}

const LIMIT = 50;

export class NotificationCenter {
  private readonly state = new ObservableValue<readonly Notification[]>([]);
  private lastId = 0;

  constructor(private readonly clock: Clock) {}

  subscribe(listener: (notifications: readonly Notification[]) => void): () => void {
    return this.state.subscribe(listener);
  }

  notify(input: NotificationInput): void {
    const notification = { ...input, id: ++this.lastId, at: this.clock.now() };

    this.state.set([notification, ...this.state.value].slice(0, LIMIT));
  }

  dismiss(id: number): void {
    const next = this.state.value.filter((notification) => notification.id !== id);
    if (next.length !== this.state.value.length) this.state.set(next);
  }

  clear(): void {
    if (this.state.value.length > 0) this.state.set([]);
  }
}
