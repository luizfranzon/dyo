import type {
  ActionDescriptor,
  ActionId,
  Activity,
  ActivityAlert,
  ActivityContent,
  ActivityId,
  IconName,
  SourceId,
} from "@shared/activity/activity";

import { type MediaSession, type PlaybackAction, type TrackKey, trackKey } from "./media-session";

export const NOW_PLAYING_ID = "media:now-playing" as ActivityId;
export const MEDIA_SOURCE_ID = "media" as SourceId;
const PRIORITY = 100;

export interface NowPlayingState {
  readonly session: MediaSession | null;
  readonly live: boolean;
  readonly dismissed: TrackKey | null;
  readonly timedOut: boolean;
  readonly timeoutScheduled: boolean;
  readonly failed: PlaybackAction | null;
}

export type NowPlayingInput =
  | { readonly type: "sessionChanged"; readonly session: MediaSession | null }
  | { readonly type: "pauseElapsed" }
  | { readonly type: "dismissed" }
  | { readonly type: "controlFailed"; readonly action: PlaybackAction }
  | { readonly type: "controlSucceeded" }
  | { readonly type: "alertElapsed" };

export type NowPlayingEffect =
  | { readonly type: "start"; readonly activity: Activity }
  | { readonly type: "update"; readonly activity: Activity }
  | { readonly type: "end" }
  | { readonly type: "schedulePauseTimeout" }
  | { readonly type: "cancelPauseTimeout" }
  | { readonly type: "scheduleAlertTimeout" }
  | { readonly type: "cancelAlertTimeout" };

export interface Decision {
  readonly state: NowPlayingState;
  readonly effects: readonly NowPlayingEffect[];
}

export const INITIAL_NOW_PLAYING: NowPlayingState = {
  session: null,
  live: false,
  dismissed: null,
  timedOut: false,
  timeoutScheduled: false,
  failed: null,
};

const FAILURES: Record<PlaybackAction, string> = {
  pause: "Não foi possível pausar a música",
  play: "Não foi possível retomar a música",
  next: "Não foi possível avançar a faixa",
  previous: "Não foi possível voltar a faixa",
};

const action = (
  id: PlaybackAction,
  label: string,
  icon: IconName,
  primary = false,
): ActionDescriptor => ({
  id: id as string as ActionId,
  label,
  icon,
  ...(primary && { primary }),
});

const actionsFor = (session: MediaSession): ActionDescriptor[] => {
  const playing = session.status === "playing";

  return [
    session.canPrevious && action("previous", "Anterior", "previous"),
    playing && session.canPause && action("pause", "Pausar", "pause", true),
    !playing && session.canPlay && action("play", "Tocar", "play", true),
    session.canNext && action("next", "Próxima", "next"),
  ].filter((descriptor) => descriptor !== false);
};

const alertFor = (failed: PlaybackAction): ActivityAlert => ({
  message: FAILURES[failed],
  retry: failed as string as ActionId,
  retryLabel: "Tentar novamente",
});

const contentFor = (session: MediaSession, failed: PlaybackAction | null): ActivityContent => {
  const subtitle = session.artist || session.album;
  const playing = session.status === "playing";

  return {
    title: session.title || "Mídia sem título",
    icon: "music",
    tone: "violet",
    ...(subtitle && { subtitle }),
    ...(session.artwork && { artwork: session.artwork }),
    ...(playing && { playing }),
    ...(!session.title && { loading: true }),
    ...(!playing && { status: "Pausado" }),
    ...(session.durationMs > 0 && {
      progress: {
        current: Math.min(Math.max(session.positionMs, 0), session.durationMs),
        total: session.durationMs,
        kind: "time" as const,
      },
    }),
    ...(failed && { alert: alertFor(failed) }),
  };
};

const toActivity = (session: MediaSession, failed: PlaybackAction | null): Activity => ({
  id: NOW_PLAYING_ID,
  source: MEDIA_SOURCE_ID,
  priority: PRIORITY,
  dismissible: true,
  content: contentFor(session, failed),
  actions: actionsFor(session),
});

const publish = (state: NowPlayingState, session: MediaSession): NowPlayingEffect => ({
  type: state.live ? "update" : "start",
  activity: toActivity(session, state.failed),
});

const cancelTimeout = (state: NowPlayingState): NowPlayingEffect[] =>
  state.timeoutScheduled ? [{ type: "cancelPauseTimeout" }] : [];

const cancelAlert = (state: NowPlayingState): NowPlayingEffect[] =>
  state.failed ? [{ type: "cancelAlertTimeout" }] : [];

const withdraw = (state: NowPlayingState): Decision => ({
  state: { ...state, live: false, timeoutScheduled: false, failed: null },
  effects: [
    ...cancelTimeout(state),
    ...cancelAlert(state),
    ...(state.live ? [{ type: "end" } as const] : []),
  ],
});

const outdatesFailure = (previous: MediaSession | null, next: MediaSession): boolean =>
  previous === null || previous.status !== next.status || trackKey(previous) !== trackKey(next);

const onSession = (previous: NowPlayingState, session: MediaSession | null): Decision => {
  if (!session) return withdraw({ ...previous, session, timedOut: false });
  if (session.status === "other") return { state: { ...previous, session }, effects: [] };

  const clearing = previous.failed !== null && outdatesFailure(previous.session, session);
  const state = { ...previous, session, ...(clearing && { failed: null }) };
  const alertEffects: NowPlayingEffect[] = clearing ? [{ type: "cancelAlertTimeout" }] : [];
  const playing = session.status === "playing";

  if (state.dismissed !== null) {
    const newTrackPlaying = playing && trackKey(session) !== state.dismissed;
    if (!newTrackPlaying) return withdraw(state);
  }

  if (playing) {
    return {
      state: { ...state, live: true, dismissed: null, timedOut: false, timeoutScheduled: false },
      effects: [...alertEffects, ...cancelTimeout(state), publish(state, session)],
    };
  }

  if (state.timedOut) return { state, effects: alertEffects };

  return {
    state: { ...state, live: true, timeoutScheduled: true },
    effects: [
      ...alertEffects,
      publish(state, session),
      ...(state.timeoutScheduled ? [] : [{ type: "schedulePauseTimeout" } as const]),
    ],
  };
};

const withFailure = (state: NowPlayingState, failed: PlaybackAction | null): Decision => {
  const next = { ...state, failed };
  const republish = next.live && next.session ? [publish(next, next.session)] : [];

  return { state: next, effects: republish };
};

export const decide = (state: NowPlayingState, input: NowPlayingInput): Decision => {
  switch (input.type) {
    case "sessionChanged":
      return onSession(state, input.session);
    case "pauseElapsed":
      return withdraw({ ...state, timedOut: true, timeoutScheduled: false });
    case "dismissed": {
      const dismissed = state.session ? trackKey(state.session) : null;

      return withdraw({ ...state, live: false, dismissed });
    }
    case "controlFailed": {
      if (!state.live) return { state, effects: [] };

      const decision = withFailure(state, input.action);

      return {
        state: decision.state,
        effects: [...cancelAlert(state), ...decision.effects, { type: "scheduleAlertTimeout" }],
      };
    }
    case "controlSucceeded":
    case "alertElapsed": {
      if (!state.failed) return { state, effects: [] };

      const decision = withFailure(state, null);
      const cancel: NowPlayingEffect[] =
        input.type === "controlSucceeded" ? [{ type: "cancelAlertTimeout" }] : [];

      return { state: decision.state, effects: [...cancel, ...decision.effects] };
    }
  }
};
