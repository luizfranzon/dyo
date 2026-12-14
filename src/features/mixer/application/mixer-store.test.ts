import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppKey, AudioSession } from "../domain/audio-app";
import { type MixerState, MixerStore } from "./mixer-store";
import { InMemoryAudioGateway } from "./testing/in-memory-audio-gateway";

const key = (name: string) => name as AppKey;
const session = (app: string, volume: number, muted = false): AudioSession => ({
  app: key(app),
  name: app,
  volume,
  muted,
});

const spotify = session("spotify.exe", 0.72);
const discord = session("discord.exe", 0.56, true);

let gateway: InMemoryAudioGateway;
let store: MixerStore;
let state: MixerState;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const apps = () => (state.status === "ready" ? state.apps : []);
const app = (name: string) => apps().find((candidate) => candidate.key === name);

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  gateway = new InMemoryAudioGateway([spotify, discord]);
  store = new MixerStore(gateway);
  store.subscribe((next) => {
    state = next;
  });
  await store.start();
});

afterEach(() => {
  store.dispose();
  vi.restoreAllMocks();
});

describe("MixerStore", () => {
  it("começa carregando e mostra um app por linha", async () => {
    const fresh = new MixerStore(gateway);
    expect(fresh.current).toEqual({ status: "loading" });

    expect(apps().map((candidate) => candidate.key)).toEqual(["spotify.exe", "discord.exe"]);
  });

  it("falha sem acesso e se recupera ao tentar de novo", async () => {
    gateway.failing = true;
    const broken = new MixerStore(gateway);
    await broken.start();
    expect(broken.current).toEqual({ status: "failed" });

    gateway.failing = false;
    const seen: string[] = [];
    broken.subscribe((next) => seen.push(next.status));
    await broken.retry();
    expect(seen).toEqual(["failed", "loading", "ready"]);
  });

  it("muda o volume na hora e envia à ponte", async () => {
    store.setVolume(key("spotify.exe"), 0.8);
    expect(app("spotify.exe")?.volume).toBe(0.8);
    await settle();

    expect(gateway.commands).toEqual(["spotify.exe volume 0.8"]);
  });

  it("arrastar a barra de um app mudo reativa o som", async () => {
    store.setVolume(key("discord.exe"), 0.6);
    expect(app("discord.exe")).toMatchObject({ volume: 0.6, muted: false });
    await settle();

    expect(gateway.commands).toEqual(["discord.exe volume 0.6", "discord.exe som"]);
  });

  it("silencia e restaura o nível anterior", async () => {
    store.toggleMuted(key("spotify.exe"));
    expect(app("spotify.exe")).toMatchObject({ volume: 0.72, muted: true });
    await settle();
    store.toggleMuted(key("spotify.exe"));
    await settle();

    expect(app("spotify.exe")).toMatchObject({ volume: 0.72, muted: false });
    expect(gateway.commands).toEqual(["spotify.exe mudo", "spotify.exe som"]);
  });

  it("durante o arraste envia só o valor mais recente", async () => {
    gateway.holding = true;
    store.setVolume(key("spotify.exe"), 0.5);
    store.setVolume(key("spotify.exe"), 0.6);
    store.setVolume(key("spotify.exe"), 0.7);
    gateway.release();
    await settle();
    gateway.release();
    await settle();

    expect(gateway.commands).toEqual(["spotify.exe volume 0.5", "spotify.exe volume 0.7"]);
  });

  it("enquanto há comando a caminho, o que chega de fora não desfaz a linha", async () => {
    gateway.holding = true;
    store.setVolume(key("spotify.exe"), 0.3);
    gateway.change([session("spotify.exe", 0.72), discord, session("teams.exe", 0.84)]);

    expect(app("spotify.exe")?.volume).toBe(0.3);
    expect(app("teams.exe")?.volume).toBe(0.84);

    gateway.release();
    await settle();
    gateway.change([session("spotify.exe", 0.3), discord]);
    expect(app("spotify.exe")?.volume).toBe(0.3);
  });

  it("um app que fecha leva junto o ajuste pendente, sem passá-lo a outra linha", async () => {
    gateway.holding = true;
    store.setVolume(key("spotify.exe"), 0.4);
    store.setVolume(key("spotify.exe"), 0.5);
    gateway.change([discord]);
    gateway.release();
    await settle();
    gateway.release();
    await settle();

    expect(gateway.commands).toEqual(["spotify.exe volume 0.4"]);
    expect(apps().map((candidate) => candidate.key)).toEqual(["discord.exe"]);
  });

  it("uma recusa volta a linha ao último estado conhecido", async () => {
    gateway.rejects = true;
    store.setVolume(key("spotify.exe"), 0.1);
    await settle();

    expect(app("spotify.exe")?.volume).toBe(0.72);
  });

  it("ignora comandos para apps que não existem ou antes de carregar", async () => {
    store.setVolume(key("nada.exe"), 0.5);
    const loading = new MixerStore(gateway);
    loading.toggleMuted(key("spotify.exe"));
    await settle();

    expect(gateway.commands).toEqual([]);
  });

  it("para de ouvir a ponte no dispose", () => {
    store.dispose();
    gateway.change([]);

    expect(apps()).toHaveLength(2);
  });
});
