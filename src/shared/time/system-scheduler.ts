import type { Cancel, Scheduler } from "./scheduler";

export class SystemScheduler implements Scheduler {
  schedule(delayMs: number, task: () => void): Cancel {
    const handle = setTimeout(task, delayMs);

    return () => clearTimeout(handle);
  }
}
