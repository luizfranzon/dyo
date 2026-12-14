import type { AppKey } from "../domain/audio-app";

export interface AppAppearance {
  readonly icon: string;
  readonly tone: "violet" | "ice" | "sky" | "haze" | "accent";
}

const KNOWN: ReadonlyArray<readonly [RegExp, AppAppearance]> = [
  [/^spotify/, { icon: "music_note", tone: "violet" }],
  [/^(chrome|msedge|firefox|brave|opera)/, { icon: "language", tone: "ice" }],
  [/^discord/, { icon: "headset_mic", tone: "sky" }],
  [/^(ms-teams|teams|zoom)/, { icon: "videocam", tone: "haze" }],
];

const FALLBACK: AppAppearance = { icon: "equalizer", tone: "accent" };

export const appearanceOf = (key: AppKey): AppAppearance =>
  KNOWN.find(([pattern]) => pattern.test(key))?.[1] ?? FALLBACK;
