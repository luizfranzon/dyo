import { describe, expect, it } from "vitest";

import { HOOK_EVENTS, install, isInstalled } from "./integration";

const exe = "C:/Program Files/Dyo/dyo.exe";

const existing = JSON.stringify({
  model: "opus",
  hooks: {
    PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "rtk hook claude" }] }],
    Stop: [{ hooks: [{ type: "command", command: "orca-agent-hook.exe claude" }] }],
  },
  statusLine: { type: "command", command: "node statusline.js", padding: 0 },
});

const installed = (text: string | null, agent: "claude" | "codex" = "claude") => {
  const result = install(text, agent, exe);
  if (!result.ok) throw new Error(result.error.type);

  return JSON.parse(result.value) as {
    hooks: Record<string, { matcher?: string; hooks: { command: string; async?: boolean }[] }[]>;
    statusLine?: { command: string; padding?: number };
    model?: string;
  };
};

describe("install", () => {
  it("acrescenta os hooks sem tirar os que já existem", () => {
    const config = installed(existing);

    expect(config.model).toBe("opus");
    expect(config.hooks["PreToolUse"]?.map((group) => group.hooks[0]?.command)).toEqual([
      "rtk hook claude",
      '"C:/Program Files/Dyo/dyo.exe" hook claude',
    ]);
    expect(Object.keys(config.hooks)).toEqual(expect.arrayContaining([...HOOK_EVENTS.claude]));
    expect(config.hooks["Stop"]?.[1]?.hooks[0]?.async).toBe(true);
    expect(config.hooks["SessionEnd"]?.[0]?.hooks[0]?.async).toBeUndefined();
  });

  it("encadeia a status line existente sem perder as opções dela", () => {
    expect(installed(existing).statusLine).toEqual({
      type: "command",
      command: '"C:/Program Files/Dyo/dyo.exe" statusline | node statusline.js',
      padding: 0,
    });
  });

  it("usa a status line silenciosa quando não havia nenhuma", () => {
    expect(installed(null).statusLine?.command).toBe(
      '"C:/Program Files/Dyo/dyo.exe" statusline --quiet',
    );
  });

  it("não duplica nada ao instalar de novo, mesmo após mover o programa", () => {
    const once = install(existing, "claude", "C:/antigo/dyo.exe");
    if (!once.ok) throw new Error();
    const twice = install(once.value, "claude", exe);
    if (!twice.ok) throw new Error();

    expect(JSON.parse(twice.value)).toEqual(installed(existing));
    const quiet = install("", "claude", "C:/antigo/dyo.exe");
    if (!quiet.ok) throw new Error();
    expect(installed(quiet.value).statusLine?.command).toBe(installed(null).statusLine?.command);
  });

  it("preserva os outros comandos de um grupo que também tinha o da Dyo", () => {
    const mixed = JSON.stringify({
      hooks: {
        Stop: [{ hooks: [{ command: "C:/x/dyo.exe hook claude" }, { command: "outro" }, 1] }],
      },
    });

    expect(installed(mixed).hooks["Stop"]?.[0]?.hooks).toEqual([{ command: "outro" }, 1]);
  });

  it("não mexe na status line do Codex", () => {
    const config = installed(null, "codex");

    expect(config.statusLine).toBeUndefined();
    expect(Object.keys(config.hooks)).toEqual([...HOOK_EVENTS.codex]);
  });

  it.each(["{ não é json", "[1]"])("recusa um arquivo ilegível: %s", (text) => {
    expect(install(text, "claude", exe)).toEqual({
      ok: false,
      error: { type: "unreadableConfig" },
    });
  });
});

describe("isInstalled", () => {
  it("reconhece quando não há mais nada a mudar", () => {
    const done = install(existing, "claude", exe);
    if (!done.ok) throw new Error();

    expect(isInstalled(done.value, "claude", exe)).toBe(true);
    expect(isInstalled(existing, "claude", exe)).toBe(false);
    expect(isInstalled("{", "claude", exe)).toBe(false);
  });
});
