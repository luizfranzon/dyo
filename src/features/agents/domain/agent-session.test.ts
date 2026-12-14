import { describe, expect, it } from "vitest";

import type { AgentEvent } from "./agent-event";
import {
  ABANDONED_AFTER_MS,
  type AgentSessions,
  applyEvent,
  expire,
  STALE_AFTER_MS,
  visibleSessions,
} from "./agent-session";
import { anEvent } from "./testing/agent-events";

const after = (...events: AgentEvent[]): AgentSessions => events.reduce(applyEvent, new Map());
const only = (...events: AgentEvent[]) => [...after(...events).values()][0];

const bash = { tool: "Bash", input: { command: "pnpm test", description: "Rodar os testes" } };

describe("applyEvent", () => {
  it("registra a sessão sem mostrá-la até haver trabalho", () => {
    const sessions = after(anEvent("started"));

    expect(sessions.size).toBe(1);
    expect(visibleSessions(sessions)).toEqual([]);
  });

  it("usa a última pasta do cwd como projeto", () => {
    expect(only(anEvent("prompted", { cwd: "/home/a/api/" }))?.project).toBe("api");
  });

  it("descreve o trabalho e conta o tempo desde o pedido", () => {
    const session = only(
      anEvent("prompted", { at: 100 }),
      anEvent("toolStarted", { at: 900, ...bash }),
    );

    expect(session).toMatchObject({
      status: "working",
      title: "Executando comando",
      detail: "Rodar os testes",
      since: 100,
    });
  });

  it("espera a aprovação dizendo o que foi pedido", () => {
    const session = only(anEvent("permission", { at: 50, ...bash }));

    expect(session).toMatchObject({
      status: "waiting",
      title: "Aguardando aprovação",
      detail: "Claude pediu para executar pnpm test.",
      since: 50,
    });
  });

  it("mostra a pergunta feita, ou diz que houve uma", () => {
    expect(only(anEvent("question", { message: "Qual banco?" }))?.detail).toBe("Qual banco?");
    expect(only(anEvent("question", { agent: "codex" }))?.detail).toBe("Codex fez uma pergunta.");
  });

  it("não reinicia a espera quando o mesmo pedido chega duas vezes", () => {
    const session = only(
      anEvent("permission", { at: 10, ...bash }),
      anEvent("permission", { at: 90, ...bash }),
    );

    expect(session?.since).toBe(10);
  });

  it("mantém a pendência até a ferramenta pedida terminar", () => {
    const pending = [
      anEvent("permission", bash),
      anEvent("toolStarted", { tool: "Read" }),
      anEvent("toolEnded", { tool: "Read" }),
    ];

    expect(only(...pending)?.status).toBe("waiting");
    expect(only(...pending, anEvent("toolEnded", { tool: "Bash" }))?.status).toBe("working");
  });

  it("guarda a primeira linha da última mensagem como resultado", () => {
    const session = only(anEvent("finished", { at: 5, message: "\n## **Pronto**\ndetalhes" }));

    expect(session).toMatchObject({ status: "done", title: "Concluído", detail: "Pronto" });
    expect(only(anEvent("finished"))?.detail).toBe("");
  });

  it("marca a falha e esquece a sessão interrompida ou encerrada", () => {
    expect(only(anEvent("failed"))?.status).toBe("failed");
    expect(visibleSessions(after(anEvent("prompted"), anEvent("interrupted")))).toEqual([]);
    expect(after(anEvent("prompted"), anEvent("ended")).size).toBe(0);
  });

  it("só considera um subagente quando ele pede permissão", () => {
    const fromSubagent = { fromSubagent: true };

    expect(after(anEvent("toolStarted", fromSubagent)).size).toBe(0);
    expect(only(anEvent("permission", fromSubagent))?.status).toBe("waiting");
  });

  it("mantém a janela conhecida quando o evento não a informa", () => {
    expect(only(anEvent("prompted"), anEvent("finished", { window: null }))?.window).toBe(7);
  });
});

describe("expire", () => {
  it("remove sessões paradas, mas preserva por mais tempo as que esperam", () => {
    const sessions = after(
      anEvent("prompted", { sessionId: "a" }),
      anEvent("permission", { sessionId: "b" }),
    );

    expect(expire(sessions, STALE_AFTER_MS - 1)).toBe(sessions);
    expect([...expire(sessions, STALE_AFTER_MS).keys()]).toEqual(["claude:b"]);
    expect(expire(sessions, ABANDONED_AFTER_MS).size).toBe(0);
  });
});

describe("visibleSessions", () => {
  it("ordena pela urgência, com o pedido mais antigo primeiro", () => {
    const sessions = after(
      anEvent("finished", { sessionId: "done", at: 1 }),
      anEvent("prompted", { sessionId: "working", at: 2 }),
      anEvent("permission", { sessionId: "new", at: 4 }),
      anEvent("permission", { sessionId: "old", at: 3 }),
      anEvent("failed", { sessionId: "failed", at: 5 }),
      anEvent("finished", { sessionId: "later", at: 6 }),
    );

    expect(visibleSessions(sessions).map((session) => session.key.split(":")[1])).toEqual([
      "old",
      "new",
      "failed",
      "working",
      "later",
      "done",
    ]);
  });
});
