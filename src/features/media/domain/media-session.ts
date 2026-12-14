import type { Brand } from "@shared/kernel/brand";

export type PlaybackStatus = "playing" | "paused" | "stopped" | "other";

export type PlaybackAction = "play" | "pause" | "next" | "previous";

export interface MediaSession {
  readonly sourceAppId: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly status: PlaybackStatus;
  readonly positionMs: number;
  readonly durationMs: number;
  readonly canPlay: boolean;
  readonly canPause: boolean;
  readonly canNext: boolean;
  readonly canPrevious: boolean;
  readonly artwork: string | null;
}

export type TrackKey = Brand<string, "TrackKey">;

export const trackKey = ({ sourceAppId, title, artist, album }: MediaSession): TrackKey =>
  JSON.stringify([sourceAppId, title, artist, album]) as TrackKey;
