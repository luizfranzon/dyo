import * as v from "valibot";

import type { AgentEvent, AgentEventKind, ToolInput } from "../domain/agent-event";

const text = v.optional(v.string());

const envelopeSchema = v.object({
  agent: v.picklist(["claude", "codex"]),
  at: v.number(),
  window: v.nullable(v.number()),
  payload: v.object({
    session_id: v.string(),
    cwd: v.string(),
    hook_event_name: v.string(),
    agent_id: text,
    tool_name: text,
    tool_input: v.optional(v.unknown()),
    last_assistant_message: v.optional(v.nullable(v.string())),
  }),
});

const toolInputSchema = v.object({
  command: v.optional(v.union([v.string(), v.array(v.string())])),
  file_path: text,
  notebook_path: text,
  description: text,
  questions: v.optional(v.array(v.object({ question: v.string() }))),
});

const KINDS: Readonly<Record<string, AgentEventKind>> = {
  SessionStart: "started",
  UserPromptSubmit: "prompted",
  PreToolUse: "toolStarted",
  PermissionRequest: "permission",
  PostToolUse: "toolEnded",
  PostToolUseFailure: "toolEnded",
  Stop: "finished",
  StopFailure: "failed",
  Interrupt: "interrupted",
  SessionEnd: "ended",
};

const QUESTION_TOOL = "AskUserQuestion";

const kindOf = (name: string, tool: string | undefined): AgentEventKind | undefined => {
  const kind = KINDS[name];
  const asks = tool === QUESTION_TOOL && (kind === "toolStarted" || kind === "permission");

  return asks ? "question" : kind;
};

/** Reads one envelope of the inbox; undefined for events the Island does not follow. */
export const parseAgentEvent = (raw: string): AgentEvent | undefined => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return undefined;
  }

  const envelope = v.safeParse(envelopeSchema, value);
  if (!envelope.success) {
    console.warn("Evento de agente inválido", v.flatten(envelope.issues));

    return undefined;
  }

  const { agent, at, window, payload } = envelope.output;
  const kind = kindOf(payload.hook_event_name, payload.tool_name);
  if (!kind) return undefined;

  const parsed = v.safeParse(toolInputSchema, payload.tool_input);
  const tool = parsed.success ? parsed.output : undefined;
  const command = Array.isArray(tool?.command) ? tool.command.join(" ") : tool?.command;
  const path = tool?.file_path ?? tool?.notebook_path;
  const input: ToolInput = {
    ...(command && { command }),
    ...(path && { path }),
    ...(tool?.description && { description: tool.description }),
  };
  const message =
    kind === "question" ? tool?.questions?.[0]?.question : payload.last_assistant_message;

  return {
    agent,
    at,
    window,
    kind,
    sessionId: payload.session_id,
    cwd: payload.cwd,
    fromSubagent: payload.agent_id !== undefined,
    ...(payload.tool_name && { tool: payload.tool_name }),
    input,
    ...(message && { message }),
  };
};
