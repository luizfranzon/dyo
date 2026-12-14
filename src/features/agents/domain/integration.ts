import { err, ok, type Result } from "@shared/kernel/result";

import type { AgentKind } from "./agent-event";

export const HOOK_EVENTS: Readonly<Record<AgentKind, readonly string[]>> = {
  claude: [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PermissionRequest",
    "PostToolUse",
    "PostToolUseFailure",
    "Stop",
    "StopFailure",
    "Interrupt",
    "SessionEnd",
  ],
  codex: [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PermissionRequest",
    "PostToolUse",
    "Stop",
    "Interrupt",
    "SessionEnd",
  ],
};

export interface ConfigError {
  readonly type: "unreadableConfig";
}

type Json = Record<string, unknown>;

const OURS = /dyo(\.exe)?"? (hook|statusline)\b/i;
const STATUS_PREFIX = /^"?[^"|]*dyo(\.exe)?"? statusline( --quiet)?( \| )?/i;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parse = (text: string | null): Result<Json, ConfigError> => {
  if (text === null || text.trim() === "") return ok({});

  try {
    const value: unknown = JSON.parse(text);

    return isObject(value) ? ok(value) : err({ type: "unreadableConfig" });
  } catch {
    return err({ type: "unreadableConfig" });
  }
};

const program = (executable: string): string =>
  executable.includes(" ") ? `"${executable}"` : executable;

const commandsOf = (group: unknown): unknown[] =>
  isObject(group) && Array.isArray(group["hooks"]) ? group["hooks"] : [];

const isOurs = (hook: unknown): boolean =>
  isObject(hook) && typeof hook["command"] === "string" && OURS.test(hook["command"]);

const withoutOurs = (groups: unknown): unknown[] =>
  (Array.isArray(groups) ? groups : []).flatMap((group: unknown) => {
    const commands = commandsOf(group);
    if (!commands.some(isOurs)) return [group];

    const others = commands.filter((hook) => !isOurs(hook));

    return others.length > 0 ? [{ ...(group as Json), hooks: others }] : [];
  });

const addHooks = (config: Json, agent: AgentKind, executable: string): Json => {
  const hooks: Json = isObject(config["hooks"]) ? { ...config["hooks"] } : {};
  const command = `${program(executable)} hook ${agent}`;

  for (const event of HOOK_EVENTS[agent]) {
    // The process may be gone before a background SessionEnd hook runs.
    const hook = { type: "command", command, ...(event !== "SessionEnd" && { async: true }) };
    hooks[event] = [...withoutOurs(hooks[event]), { hooks: [hook] }];
  }

  return { ...config, hooks };
};

const addStatusLine = (config: Json, executable: string): Json => {
  const current = isObject(config["statusLine"]) ? config["statusLine"] : {};
  const command = typeof current["command"] === "string" ? current["command"] : "";
  const original = command.replace(STATUS_PREFIX, "");
  const tee = `${program(executable)} statusline`;

  return {
    ...config,
    statusLine: {
      ...current,
      type: "command",
      command: original ? `${tee} | ${original}` : `${tee} --quiet`,
    },
  };
};

export const install = (
  text: string | null,
  agent: AgentKind,
  executable: string,
): Result<string, ConfigError> => {
  const config = parse(text);
  if (!config.ok) return config;

  const hooked = addHooks(config.value, agent, executable);
  const complete = agent === "claude" ? addStatusLine(hooked, executable) : hooked;

  return ok(`${JSON.stringify(complete, null, 2)}\n`);
};

export const isInstalled = (text: string | null, agent: AgentKind, executable: string): boolean => {
  const next = install(text, agent, executable);
  const current = parse(text);

  return next.ok && current.ok && next.value === `${JSON.stringify(current.value, null, 2)}\n`;
};
