import { err, ok, type Result } from "@shared/kernel/result";
import * as v from "valibot";

import type { UsageError } from "../application/usage-gateway";
import type { UsageReading, UsageWindow } from "../domain/usage";

const claudeWindow = v.optional(
  v.nullable(v.object({ used_percentage: v.number(), resets_at: v.number() })),
);

const claudeSchema = v.object({
  at: v.number(),
  payload: v.object({
    rate_limits: v.object({ five_hour: claudeWindow, seven_day: claudeWindow }),
  }),
});

const codexWindow = v.optional(
  v.nullable(
    v.object({
      usedPercent: v.number(),
      windowDurationMins: v.number(),
      resetsAt: v.number(),
    }),
  ),
);

const codexSchema = v.object({
  result: v.object({ rateLimits: v.object({ primary: codexWindow, secondary: codexWindow }) }),
});

const failureSchema = v.object({ error: v.object({ message: v.string() }) });

const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

export const parseClaudeStatus = (raw: string): UsageReading | null => {
  const parsed = v.safeParse(claudeSchema, json(raw));
  if (!parsed.success) return null;

  const { five_hour, seven_day } = parsed.output.payload.rate_limits;
  const windows: UsageWindow[] = [
    { minutes: 300, window: five_hour },
    { minutes: 10_080, window: seven_day },
  ].flatMap(({ minutes, window }) =>
    window
      ? [{ minutes, usedPercent: window.used_percentage, resetsAt: window.resets_at * 1000 }]
      : [],
  );

  return { windows, readAt: parsed.output.at };
};

export const parseCodexLimits = (raw: string, readAt: number): Result<UsageReading, UsageError> => {
  const value = json(raw);
  const failure = v.safeParse(failureSchema, value);
  if (failure.success) {
    const { message } = failure.output.error;
    const signedOut = /auth|log ?in|sign ?in/i.test(message);

    return err({ type: signedOut ? "disconnected" : "unavailable", message });
  }

  const parsed = v.safeParse(codexSchema, value);
  if (!parsed.success) return err({ type: "unavailable", message: "resposta inesperada" });

  const { primary, secondary } = parsed.output.result.rateLimits;
  const windows = [primary, secondary].flatMap((window) =>
    window
      ? [
          {
            minutes: window.windowDurationMins,
            usedPercent: window.usedPercent,
            resetsAt: window.resetsAt * 1000,
          },
        ]
      : [],
  );

  return ok({ windows, readAt });
};
