import type { Activity } from "@shared/activity/activity";
import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import { actionId } from "@shared/activity/testing/activity-fixtures";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { beforeEach, describe, expect, it } from "vitest";

import { anEvent } from "../domain/testing/agent-events";
import { type AgentRow, AgentSource } from "./agent-source";
import { InMemoryAgentGateway } from "./testing/in-memory-agent-gateway";

let channel: InMemoryActivityChannel;
let scheduler: ManualScheduler;
let gateway: InMemoryAgentGateway;
let source: AgentSource;
let activities: readonly Activity[];
let rows: readonly AgentRow[];

beforeEach(async () => {
  channel = new InMemoryActivityChannel();
  scheduler = new ManualScheduler();
  gateway = new InMemoryAgentGateway();
  source = new AgentSource({
    publisher: channel,
    scheduler,
    clock: scheduler.clock,
    gateway,
    settledVisibleMs: 60_000,
  });
  channel.subscribe((next) => {
    activities = next;
  });
  source.subscribe((next) => {
    rows = next;
  });
  await source.start();
});

const flush = () => new Promise((resolve) => setTimeout(resolve));

const arrive = async (...events: Parameters<InMemoryAgentGateway["arrive"]>) => {
  gateway.arrive(...events);
  await flush();
};

const press = async (activity: Activity, action: string) => {
  channel.invokeAction(activity.id, actionId(action));
  await flush();
};

const bash = { tool: "Bash", input: { command: "pnpm test" } };
const now = () => scheduler.clock.now();

describe("AgentSource", () => {
  it("publica o trabalho em andamento e atualiza o tempo", async () => {
    await arrive(anEvent("prompted", { at: now() }));
    scheduler.advanceBy(68_000);

    expect(activities).toHaveLength(1);
    expect(activities[0]).toMatchObject({
      priority: 40,
      dismissible: false,
      content: {
        title: "Claude",
        subtitle: "dyo · Trabalhando",
        icon: "claude",
        tone: "coral",
        report: { state: "working", elapsed: "1min 08s", attention: false },
      },
    });
    expect(rows).toEqual([
      { key: "claude:s1", agent: "claude", project: "dyo", status: "working", canOpen: true },
    ]);
  });

  it("chama atenção para o pedido mais antigo e numera os demais", async () => {
    await arrive(
      anEvent("permission", { sessionId: "b", at: now() + 5, ...bash }),
      anEvent("permission", { sessionId: "a", at: now(), agent: "codex", ...bash }),
    );

    const [first, second] = activities.toSorted((x, y) => y.priority - x.priority);
    expect(first).toMatchObject({
      priority: 150,
      content: { tone: "teal", report: { attention: true, position: "1 de 2" } },
    });
    expect(first?.actions.map((action) => action.label)).toEqual(["Abrir sessão", "Recolher"]);
    expect(second?.priority).toBe(149);
    expect(second?.content.report?.position).toBeUndefined();
  });

  it("recolhe o card sem descartar o pedido", async () => {
    await arrive(anEvent("permission", { at: now(), ...bash }));
    await press(activities[0]!, "collapse");

    expect(activities[0]).toMatchObject({ priority: 148, dismissible: false });
    expect(activities[0]?.content.report?.attention).toBe(false);
  });

  it("abre o terminal da sessão e desiste dele quando foi fechado", async () => {
    await arrive(anEvent("permission", { at: now(), ...bash }));
    await press(activities[0]!, "open");

    expect(gateway.focused).toEqual([7]);

    gateway.closedWindows.add(7);
    await source.open("claude:s1");

    expect(activities[0]?.content.report?.open).toBeUndefined();
    await source.open("claude:s1");
    await source.open("desconhecida");
    expect(gateway.focused).toEqual([7]);
  });

  it("tira a conclusão depois de um minuto, mas mantém a linha no widget", async () => {
    await arrive(anEvent("finished", { at: now(), window: null }));

    expect(activities[0]).toMatchObject({ priority: 120, dismissible: true, actions: [] });

    scheduler.advanceBy(60_000);

    expect(activities).toEqual([]);
    expect(rows[0]?.status).toBe("done");
  });

  it("não republica uma conclusão descartada", async () => {
    await arrive(anEvent("failed", { at: now() }));
    channel.dismiss(activities[0]!.id);
    scheduler.advanceBy(2000);

    expect(activities).toEqual([]);

    await arrive(anEvent("prompted", { at: now() }));
    expect(activities).toHaveLength(1);
  });

  it("retira a Activity quando a sessão termina", async () => {
    await arrive(anEvent("prompted", { at: now() }));
    await arrive(anEvent("ended", { at: now() }));

    expect(activities).toEqual([]);
    expect(rows).toEqual([]);
  });

  it("para de ouvir depois de descartada", async () => {
    source.dispose();
    await arrive(anEvent("prompted", { at: now() }));

    expect(activities).toEqual([]);
  });
});
