import { describe, expect, it } from "vitest";

import {
  type AppKey,
  type AudioSession,
  clampVolume,
  groupByApp,
  percent,
  volumeIcon,
  withMuted,
  withVolume,
} from "./audio-app";

const session = (app: string, volume: number, muted = false): AudioSession => ({
  app: app as AppKey,
  name: app,
  volume,
  muted,
});

describe("apps de áudio", () => {
  it("junta as sessões de um mesmo app numa linha só, na ordem em que aparecem", () => {
    const apps = groupByApp([
      session("chrome.exe", 0.3, true),
      session("spotify.exe", 0.72),
      session("chrome.exe", 0.38, false),
    ]);

    expect(apps).toEqual([
      { key: "chrome.exe", name: "chrome.exe", volume: 0.38, muted: false },
      { key: "spotify.exe", name: "spotify.exe", volume: 0.72, muted: false },
    ]);
    expect(groupByApp([session("a", 0.2, true), session("a", 0.1, true)])[0]?.muted).toBe(true);
  });

  it("limita o volume entre 0 e 100%, em passos de 1%", () => {
    expect(clampVolume(1.4)).toBe(1);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(0.723)).toBe(0.72);
    expect(percent(0.56)).toBe(56);
  });

  it("distingue mudo de volume zero", () => {
    expect(volumeIcon({ volume: 0.56, muted: true })).toBe("volume_off");
    expect(volumeIcon({ volume: 0, muted: false })).toBe("volume_mute");
    expect(volumeIcon({ volume: 0.38, muted: false })).toBe("volume_down");
    expect(volumeIcon({ volume: 0.72, muted: false })).toBe("volume_up");
  });

  it("mexer no volume reativa o som; o mudo preserva o nível", () => {
    const [discord] = groupByApp([session("discord.exe", 0.56, true)]);

    expect(withVolume(discord!, 0.6)).toMatchObject({ volume: 0.6, muted: false });
    expect(withMuted(discord!, false)).toMatchObject({ volume: 0.56, muted: false });
  });
});
