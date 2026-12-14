import { err } from "@shared/kernel/result";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { beforeEach, describe, expect, it } from "vitest";

import { InMemoryUsageGateway } from "./testing/in-memory-usage-gateway";
import { type UsageState, UsageStore } from "./usage-store";

const reading = { readAt: 1, windows: [{ minutes: 300, usedPercent: 10, resetsAt: 2 }] };

let gateway: InMemoryUsageGateway;
let scheduler: ManualScheduler;
let store: UsageStore;
let state: UsageState;

const flush = () => new Promise((resolve) => setTimeout(resolve));

const advance = async (ms: number) => {
  scheduler.advanceBy(ms);
  await flush();
};

const listen = async () => {
  store.subscribe((next) => {
    state = next;
  });
  await flush();
};

beforeEach(() => {
  gateway = new InMemoryUsageGateway();
  scheduler = new ManualScheduler();
  store = new UsageStore({ gateway, scheduler, claudeEveryMs: 10, codexEveryMs: 100_000 });
});

const broken = () => Promise.reject(new Error("ponte"));

describe("UsageStore", () => {
  it("não lê nada enquanto ninguém pergunta", async () => {
    await flush();

    expect(gateway.codexReads).toBe(0);
  });

  it("lê os dois provedores e volta a ler no intervalo de cada um", async () => {
    gateway.answer(reading);
    await listen();

    expect(state.claude).toEqual({ status: "noData" });
    expect(state.codex).toMatchObject({ status: "ready" });

    gateway.claudeReading = reading;
    await advance(10);

    expect(state.claude).toMatchObject({ status: "ready" });
    expect(gateway.codexReads).toBe(1);
    await listen();
    expect(gateway.codexReads).toBe(1);
  });

  it("volta a conferir logo uma conta desconectada", async () => {
    await listen();
    await store.connectCodex();
    await advance(30_000);

    expect(gateway.logins).toBe(1);
    expect(gateway.codexReads).toBe(2);
    expect(state.codex).toEqual({ status: "disconnected" });
  });

  it("separa a falha da desconexão e permite tentar de novo", async () => {
    gateway.codexResult = err({ type: "unavailable", message: "sem rede" });
    await listen();

    expect(state.codex).toEqual({ status: "failed" });

    gateway.answer(reading);
    await store.retry("codex");

    expect(state.codex).toMatchObject({ status: "ready" });
  });

  it("não derruba o app quando a ponte lança um erro", async () => {
    gateway.claude = broken;
    gateway.connectCodex = broken;
    await listen();
    await store.connectCodex();

    expect(state.claude).toEqual({ status: "failed" });
  });

  it("para de ler quando descartada", async () => {
    await listen();
    store.dispose();
    await advance(200_000);

    expect(gateway.codexReads).toBe(1);
  });
});
