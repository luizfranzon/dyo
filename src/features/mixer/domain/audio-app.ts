import type { Brand } from "@shared/kernel/brand";

export type AppKey = Brand<string, "AppKey">;

export interface AudioSession {
  readonly app: AppKey;
  readonly name: string;
  readonly volume: number;
  readonly muted: boolean;
}

export interface AudioApp {
  readonly key: AppKey;
  readonly name: string;
  readonly volume: number;
  readonly muted: boolean;
}

export type VolumeIcon = "volume_off" | "volume_mute" | "volume_down" | "volume_up";

export const groupByApp = (sessions: readonly AudioSession[]): AudioApp[] => {
  const apps = new Map<AppKey, AudioApp>();

  for (const session of sessions) {
    const known = apps.get(session.app);
    apps.set(
      session.app,
      known
        ? {
            ...known,
            volume: clampVolume(Math.max(known.volume, session.volume)),
            muted: known.muted && session.muted,
          }
        : {
            key: session.app,
            name: session.name,
            volume: clampVolume(session.volume),
            muted: session.muted,
          },
    );
  }

  return [...apps.values()];
};

export const clampVolume = (volume: number): number =>
  Math.round(Math.min(Math.max(volume, 0), 1) * 100) / 100;

export const percent = (volume: number): number => Math.round(volume * 100);

export const volumeIcon = ({ volume, muted }: Pick<AudioApp, "volume" | "muted">): VolumeIcon => {
  if (muted) return "volume_off";
  if (volume === 0) return "volume_mute";

  return volume < 0.5 ? "volume_down" : "volume_up";
};

export const withVolume = (app: AudioApp, volume: number): AudioApp => ({
  ...app,
  volume: clampVolume(volume),
  muted: false,
});

export const withMuted = (app: AudioApp, muted: boolean): AudioApp => ({ ...app, muted });
