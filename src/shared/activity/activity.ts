import type { Brand } from "../kernel/brand";

export type ActivityId = Brand<string, "ActivityId">;
export type SourceId = Brand<string, "SourceId">;
export type ActionId = Brand<string, "ActionId">;

export type IconName =
  | "music"
  | "play"
  | "pause"
  | "next"
  | "previous"
  | "stop"
  | "timer"
  | "claude"
  | "codex";

export type Tone = "violet" | "coral" | "teal";

/** A status card: who is reporting, what happened and how long ago. */
export interface ActivityReport {
  readonly origin: string;
  readonly context: string;
  readonly state: "waiting" | "working" | "done" | "failed";
  readonly title: string;
  readonly detail: string;
  readonly elapsed: string;
  readonly position?: string;
  /** Asks the Island for the larger Compact, without waiting for the pointer. */
  readonly attention: boolean;
  readonly open?: ActionId;
  readonly collapse?: ActionId;
}

export interface ActivityAlert {
  readonly message: string;
  readonly retry: ActionId;
  readonly retryLabel: string;
}

export interface ActivityContent {
  readonly title: string;
  readonly subtitle?: string;
  readonly status?: string;
  readonly badge?: string;
  readonly progress?: {
    readonly current: number;
    readonly total: number;
    readonly kind?: "time";
  };
  readonly icon?: IconName;
  readonly artwork?: string;
  readonly tone?: Tone;
  readonly playing?: boolean;
  readonly loading?: boolean;
  readonly alert?: ActivityAlert;
  readonly report?: ActivityReport;
}

export interface ActionDescriptor {
  readonly id: ActionId;
  readonly label: string;
  readonly icon?: IconName;
  readonly primary?: boolean;
}

export interface Activity {
  readonly id: ActivityId;
  readonly source: SourceId;
  readonly priority: number;
  readonly dismissible: boolean;
  readonly content: ActivityContent;
  readonly actions: readonly ActionDescriptor[];
}
