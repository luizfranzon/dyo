import type { Activity } from "@shared/activity/activity";
import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import { actionId } from "@shared/activity/testing/activity-fixtures";
import { FakeClock } from "@shared/time/testing/fake-clock";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MediaSession } from "../domain/media-session";
import { NOW_PLAYING_ID } from "../domain/now-playing";
import { NowPlayingSource } from "./now-playing-source";
import { InMemoryPlaybackGateway } from "./testing/in-memory-playback-gateway";

const PAUSE_TIMEOUT = 300_000;

const track: MediaSession = {
  sourceAppId: "Spotify.exe",
  title: "Faixa A",
  artist: "Artista",
  album: "Álbum",
  status: "playing",
  positionMs: 1000,
  durationMs: 2000,
  canPlay: true,
  canPause: true,
  canNext: true,
  canPrevious: true,
  artwork: null,
};
const paused: MediaSession = { ...track, status: "paused" };
const other: MediaSession = { ...track, title: "Faixa B" };

let playback: InMemoryPlaybackGateway;
let channel: InMemoryActivityChannel;
let scheduler: ManualScheduler;
let source: NowPlayingSource;
let activities: readonly Activity[];
let publications: number;

beforeEach(async () => {
  playback = new InMemoryPlaybackGateway();
  channel = new InMemoryActivityChannel();
  scheduler = new ManualScheduler(new FakeClock());
  source = new NowPlayingSource({
    playback,
    publisher: channel,
    scheduler,
    pauseTimeoutMs: PAUSE_TIMEOUT,
  });
  publications = 0;
  channel.subscribe((next) => {
    activities = next;
    publications++;
  });
  await source.start();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const playingNow = () => activities[0];
const actions = () => playingNow()?.actions.map((action) => action.label);

describe("conteúdo do Now Playing", () => {
  it("publica a faixa atual como uma Activity dispensável", () => {
    playback.change(track);

    expect(playingNow()).toMatchObject({
      id: NOW_PLAYING_ID,
      priority: 100,
      dismissible: true,
      content: {
        title: "Faixa A",
        subtitle: "Artista",
        icon: "music",
        tone: "violet",
        progress: { current: 1000, total: 2000, kind: "time" },
      },
    });
    expect(playingNow()?.content.status).toBeUndefined();
  });

  it("usa o álbum quando falta o artista", () => {
    playback.change({ ...track, artist: "" });

    expect(playingNow()?.content.subtitle).toBe("Álbum");
  });

  it("marca a reprodução só enquanto a música toca", () => {
    playback.change(track);
    expect(playingNow()?.content.playing).toBe(true);

    playback.change(paused);
    expect(playingNow()?.content.playing).toBeUndefined();
  });

  it("destaca pausar e retomar entre as Actions", () => {
    playback.change(track);
    expect(
      playingNow()
        ?.actions.filter((action) => action.primary)
        .map((a) => a.id),
    ).toEqual(["pause"]);
  });

  it("leva a capa quando o player a envia", () => {
    playback.change({ ...track, artwork: "data:image/png;base64,AAAA" });

    expect(playingNow()?.content.artwork).toBe("data:image/png;base64,AAAA");
  });

  it("omite o que o player não informa", () => {
    playback.change({ ...track, title: "", artist: "", album: "", durationMs: 0 });

    expect(playingNow()?.content).toEqual({
      title: "Mídia sem título",
      icon: "music",
      tone: "violet",
      playing: true,
      loading: true,
    });
  });

  it("oferece só as Actions que o player aceita", () => {
    playback.change(track);
    expect(actions()).toEqual(["Anterior", "Pausar", "Próxima"]);

    playback.change(paused);
    expect(actions()).toEqual(["Anterior", "Tocar", "Próxima"]);
    expect(playingNow()?.content.status).toBe("Pausado");

    playback.change({ ...track, canPause: false, canNext: false, canPrevious: false });
    expect(actions()).toEqual([]);
  });

  it("começa pela sessão que já existia", async () => {
    const channelAtBoot = new InMemoryActivityChannel();
    await new NowPlayingSource({
      playback: new InMemoryPlaybackGateway(track),
      publisher: channelAtBoot,
      scheduler,
      pauseTimeoutMs: PAUSE_TIMEOUT,
    }).start();
    let seen: readonly Activity[] = [];
    channelAtBoot.subscribe((next) => {
      seen = next;
    });

    expect(seen).toHaveLength(1);
  });

  it("ignora o estado transitório", () => {
    playback.change(track);
    const before = publications;
    playback.change({ ...track, status: "other" });

    expect(publications).toBe(before);
  });

  it("encerra quando a sessão fecha", () => {
    playback.change(track);
    playback.change(null);

    expect(activities).toEqual([]);
  });
});

describe("pausa", () => {
  beforeEach(() => {
    playback.change(track);
    playback.change(paused);
  });

  it("encerra depois do tempo de pausa, sem reiniciar o prazo a cada evento", () => {
    scheduler.advanceBy(PAUSE_TIMEOUT - 1000);
    playback.change({ ...paused, positionMs: 1500 });
    expect(activities).toHaveLength(1);

    scheduler.advanceBy(1000);
    expect(activities).toEqual([]);
  });

  it("depois de encerrada, só volta se a reprodução retomar", () => {
    scheduler.advanceBy(PAUSE_TIMEOUT);
    playback.change(paused);
    expect(activities).toEqual([]);

    playback.change(track);
    expect(activities).toHaveLength(1);
  });

  it("cancela o encerramento se voltar a tocar", () => {
    playback.change(track);
    scheduler.advanceBy(PAUSE_TIMEOUT * 2);

    expect(activities).toHaveLength(1);
  });

  it("trata parada como pausa", () => {
    playback.change({ ...track, status: "stopped" });
    scheduler.advanceBy(PAUSE_TIMEOUT);

    expect(activities).toEqual([]);
  });
});

describe("Dismiss", () => {
  beforeEach(() => {
    playback.change(track);
    channel.dismiss(NOW_PLAYING_ID);
  });

  it("não volta com a mesma faixa", () => {
    playback.change({ ...track, positionMs: 1800 });
    playback.change(paused);
    playback.change(track);
    playback.change(null);
    playback.change(track);

    expect(activities).toEqual([]);
  });

  it("volta quando uma nova faixa começa a tocar", () => {
    playback.change({ ...other, status: "paused" });
    expect(activities).toEqual([]);

    playback.change(other);
    expect(playingNow()?.content.title).toBe("Faixa B");
  });

  it("cancela o temporizador de pausa", () => {
    playback.change(other);
    playback.change({ ...other, status: "paused" });
    channel.dismiss(NOW_PLAYING_ID);
    const before = publications;
    scheduler.advanceBy(PAUSE_TIMEOUT);

    expect(publications).toBe(before);
  });
});

describe("Actions", () => {
  it("envia o comando ao player", () => {
    playback.change(track);
    channel.invokeAction(NOW_PLAYING_ID, actionId("pause"));

    expect(playback.controls).toEqual(["pause"]);
  });

  it("registra o comando recusado sem quebrar", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    playback.rejects = true;
    playback.change(track);
    channel.invokeAction(NOW_PLAYING_ID, actionId("next"));
    await Promise.resolve();

    expect(warn).toHaveBeenCalledOnce();
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("falha de controle", () => {
  beforeEach(async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    playback.rejects = true;
    playback.change(track);
    channel.invokeAction(NOW_PLAYING_ID, actionId("pause"));
    await settle();
  });

  it("avisa o que falhou e oferece repetir o mesmo comando", () => {
    expect(playingNow()?.content.alert).toEqual({
      message: "Não foi possível pausar a música",
      retry: "pause",
      retryLabel: "Tentar novamente",
    });
  });

  it("some quando a repetição dá certo", async () => {
    playback.rejects = false;
    channel.invokeAction(NOW_PLAYING_ID, actionId("pause"));
    await settle();

    expect(playback.controls).toEqual(["pause", "pause"]);
    expect(playingNow()?.content.alert).toBeUndefined();
  });

  it("some sozinho depois de um tempo", () => {
    scheduler.advanceBy(8000);

    expect(playingNow()?.content.alert).toBeUndefined();
  });

  it("continua enquanto só o progresso avança", () => {
    playback.change({ ...track, positionMs: 1500 });

    expect(playingNow()?.content.alert?.retry).toBe("pause");
  });

  it("perde o sentido quando a faixa ou o estado mudam", () => {
    playback.change(paused);

    expect(playingNow()?.content.alert).toBeUndefined();
    scheduler.advanceBy(8000);
    expect(playingNow()?.content.alert).toBeUndefined();
  });

  it("descarta o aviso quando a sessão fecha", () => {
    playback.change(null);
    playback.change(track);

    expect(playingNow()?.content.alert).toBeUndefined();
  });

  it("um novo aviso reinicia o prazo", async () => {
    scheduler.advanceBy(6000);
    channel.invokeAction(NOW_PLAYING_ID, actionId("next"));
    await settle();
    scheduler.advanceBy(6000);

    expect(playingNow()?.content.alert?.message).toBe("Não foi possível avançar a faixa");
  });
});

describe("falha sem Activity", () => {
  it("ignora a recusa que chega depois de a sessão fechar", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    playback.rejects = true;
    playback.change(track);
    channel.invokeAction(NOW_PLAYING_ID, actionId("pause"));
    playback.change(null);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(activities).toEqual([]);
  });
});

describe("ciclo de vida", () => {
  it("para de reagir depois do dispose", () => {
    source.dispose();
    playback.change(track);

    expect(activities).toEqual([]);
  });

  it("segue funcionando se a leitura inicial falhar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = new InMemoryPlaybackGateway();
    broken.current = () => Promise.reject(new Error("sem ponte"));

    await new NowPlayingSource({
      playback: broken,
      publisher: new InMemoryActivityChannel(),
      scheduler,
      pauseTimeoutMs: PAUSE_TIMEOUT,
    }).start();

    expect(error).toHaveBeenCalledOnce();
  });
});
