import type { Activity } from "@shared/activity/activity";
import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import { actionId } from "@shared/activity/testing/activity-fixtures";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { beforeEach, describe, expect, it } from "vitest";

import { type TimerSnapshot, TimerSource } from "./timer-source";

let channel: InMemoryActivityChannel;
let scheduler: ManualScheduler;
let timer: TimerSource;
let activities: readonly Activity[];
let snapshot: TimerSnapshot;
let notified: string[];

beforeEach(() => {
  channel = new InMemoryActivityChannel();
  scheduler = new ManualScheduler();
  notified = [];
  timer = new TimerSource({
    publisher: channel,
    scheduler,
    clock: scheduler.clock,
    notifier: { notify: ({ title, body }) => notified.push(`${title}: ${body}`) },
    defaultDurationMs: 120_000,
    doneVisibleMs: 60_000,
  });
  channel.subscribe((next) => {
    activities = next;
  });
  timer.subscribe((next) => {
    snapshot = next;
  });
  timer.start();
});

const press = (action: string) => {
  const [activity] = activities;
  channel.invokeAction(activity!.id, actionId(action));
};

describe("TimerSource", () => {
  it("ajusta os minutos só antes de começar, dentro dos limites", () => {
    timer.adjust(1);
    expect(snapshot).toEqual({
      status: "ready",
      remaining: "3:00",
      remainingMs: 180_000,
      durationMs: 180_000,
    });

    timer.adjust(-10);
    expect(snapshot.remaining).toBe("1:00");
    timer.adjust(500);
    expect(snapshot.remaining).toBe("180:00");

    timer.run();
    timer.adjust(-1);
    expect(snapshot.remaining).toBe("180:00");
  });

  it("vira uma Activity que conta a cada segundo", () => {
    timer.run();
    scheduler.advanceBy(1000);

    expect(snapshot).toMatchObject({ status: "running", remaining: "1:59", remainingMs: 119_000 });
    expect(activities[0]?.content).toMatchObject({ title: "Timer", badge: "1:59", tone: "coral" });
    expect(activities[0]?.actions[0]).toMatchObject({ id: "pause", primary: true });
    expect(activities[0]?.dismissible).toBe(false);
  });

  it("pausa, retoma e cancela pelas Actions", () => {
    timer.run();
    scheduler.advanceBy(1500);
    press("pause");
    scheduler.advanceBy(10_000);

    expect(snapshot).toMatchObject({ status: "paused", remaining: "1:59" });
    expect(activities[0]?.content.status).toBe("Pausado");

    press("resume");
    scheduler.advanceBy(500);
    expect(snapshot).toMatchObject({ status: "running", remaining: "1:58" });

    press("cancel");
    scheduler.advanceBy(200_000);
    expect(snapshot).toMatchObject({ status: "ready", remaining: "2:00" });
    expect(activities).toEqual([]);
    expect(notified).toEqual([]);
  });

  it("ao terminar, avisa e fica em destaque por um tempo", () => {
    timer.run();
    scheduler.advanceBy(120_000);

    expect(notified).toEqual(["Tempo esgotado: Seu timer de 2 minutos terminou."]);
    expect(activities).toMatchObject([{ id: "timer:done", dismissible: true }]);
    expect(snapshot.status).toBe("ready");

    scheduler.advanceBy(60_000);
    expect(activities).toEqual([]);
  });

  it("diz o tempo no singular quando é um minuto", () => {
    timer.adjust(-1);
    timer.run();
    scheduler.advanceBy(60_000);

    expect(notified).toEqual(["Tempo esgotado: Seu timer de 1 minuto terminou."]);
  });

  it("começar de novo tira o aviso anterior", () => {
    timer.run();
    scheduler.advanceBy(120_000);
    timer.run();

    expect(activities).toMatchObject([{ id: "timer:running" }]);
  });

  it("ignora comandos sem sentido e para no dispose", () => {
    timer.pause();
    timer.cancel();
    expect(activities).toEqual([]);

    timer.run();
    timer.run();
    timer.dispose();
    scheduler.advanceBy(200_000);

    expect(notified).toEqual([]);
  });
});
