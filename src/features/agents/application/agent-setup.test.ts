import { describe, expect, it } from "vitest";

import { AgentSetup, type SetupState } from "./agent-setup";
import { InMemoryConfigFiles } from "./testing/in-memory-config-files";

const watch = (files: InMemoryConfigFiles) => {
  const setup = new AgentSetup(files);
  const states: SetupState[] = [];
  setup.subscribe((state) => states.push(state));

  return { setup, states };
};

describe("AgentSetup", () => {
  it("configura os dois agentes e reconhece a instalação depois", async () => {
    const files = new InMemoryConfigFiles();
    const { setup, states } = watch(files);

    await setup.check();
    await setup.configure();
    await setup.check();

    expect(states).toEqual(["checking", "missing", "ready"]);
    expect([...files.written.keys()]).toEqual(["claude", "codex"]);
  });

  it("não sobrescreve um arquivo que não consegue ler", async () => {
    const files = new InMemoryConfigFiles({ claude: "{" });
    const { setup, states } = watch(files);

    await setup.configure();

    expect(states.at(-1)).toBe("failed");
    expect(files.written.size).toBe(0);
  });

  it("informa quando o disco falha", async () => {
    const files = new InMemoryConfigFiles();
    files.broken = true;
    const { setup, states } = watch(files);

    await setup.check();
    expect(states.at(-1)).toBe("failed");

    await setup.configure();
    expect(states.at(-1)).toBe("failed");
  });
});
