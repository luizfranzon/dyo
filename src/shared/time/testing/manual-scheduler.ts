import type { Cancel, Scheduler } from "../scheduler";
import { FakeClock } from "./fake-clock";

interface Task {
  readonly dueAt: number;
  readonly run: () => void;
}

export class ManualScheduler implements Scheduler {
  private readonly tasks = new Set<Task>();

  constructor(readonly clock: FakeClock = new FakeClock()) {}

  schedule(delayMs: number, run: () => void): Cancel {
    const task = { dueAt: this.clock.now() + delayMs, run };
    this.tasks.add(task);

    return () => {
      this.tasks.delete(task);
    };
  }

  advanceBy(ms: number): void {
    const target = this.clock.now() + ms;

    for (;;) {
      const [next] = [...this.tasks]
        .filter((task) => task.dueAt <= target)
        .toSorted((a, b) => a.dueAt - b.dueAt);

      if (!next) break;

      this.tasks.delete(next);
      this.clock.set(next.dueAt);
      next.run();
    }

    this.clock.set(target);
  }
}
