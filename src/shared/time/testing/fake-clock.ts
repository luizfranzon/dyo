import type { Clock } from "../clock";

export class FakeClock implements Clock {
  private time: number;

  constructor(start = 0) {
    this.time = start;
  }

  now(): number {
    return this.time;
  }

  set(time: number): void {
    this.time = time;
  }
}
