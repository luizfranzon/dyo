import { afterEach, describe, expect, it, vi } from "vitest";

import { SystemClock } from "./system-clock";
import { SystemScheduler } from "./system-scheduler";
import { ManualScheduler } from "./testing/manual-scheduler";

afterEach(() => {
  vi.useRealTimers();
});

describe("relógio e agendador do sistema", () => {
  it("usa o tempo real", () => {
    vi.useFakeTimers({ now: 1000 });

    expect(new SystemClock().now()).toBe(1000);
  });

  it("executa a tarefa depois do atraso, a menos que cancelada", () => {
    vi.useFakeTimers();
    const ran: string[] = [];
    const scheduler = new SystemScheduler();

    scheduler.schedule(10, () => ran.push("kept"));
    scheduler.schedule(10, () => ran.push("cancelled"))();
    vi.advanceTimersByTime(10);

    expect(ran).toEqual(["kept"]);
  });
});

describe("ManualScheduler", () => {
  it("executa as tarefas na ordem de vencimento, inclusive as reagendadas", () => {
    const scheduler = new ManualScheduler();
    const ran: number[] = [];

    scheduler.schedule(20, () => ran.push(scheduler.clock.now()));
    scheduler.schedule(5, () => {
      ran.push(scheduler.clock.now());
      scheduler.schedule(5, () => ran.push(scheduler.clock.now()));
    });
    scheduler.schedule(50, () => ran.push(-1));
    scheduler.advanceBy(30);

    expect(ran).toEqual([5, 10, 20]);
    expect(scheduler.clock.now()).toBe(30);
  });

  it("não executa tarefa cancelada", () => {
    const scheduler = new ManualScheduler();
    const ran: string[] = [];

    scheduler.schedule(5, () => ran.push("x"))();
    scheduler.advanceBy(10);

    expect(ran).toEqual([]);
  });
});
