import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import { SystemClock } from "@shared/time/system-clock";
import { SystemScheduler } from "@shared/time/system-scheduler";
import { reducedMotion } from "@shared/ui/motion";
import { type Accessor, createSignal } from "solid-js";

import { AgentSetup } from "../features/agents/application/agent-setup";
import { AgentSource } from "../features/agents/application/agent-source";
import { TauriAgentGateway } from "../features/agents/infrastructure/tauri-agent-gateway";
import { TauriConfigFiles } from "../features/agents/infrastructure/tauri-config-files";
import { BoardStore } from "../features/board/application/board-store";
import { LocalStorageBoardRepository } from "../features/board/infrastructure/local-storage-board-repository";
import { IslandController } from "../features/island/application/island-controller";
import { StaticLayoutProvider } from "../features/island/infrastructure/static-layout-provider";
import { TauriDesktopGateway } from "../features/island/infrastructure/tauri-desktop-gateway";
import { TauriDisplayGateway } from "../features/island/infrastructure/tauri-display-gateway";
import { TauriIslandSurface } from "../features/island/infrastructure/tauri-island-surface";
import { NowPlayingSource } from "../features/media/application/now-playing-source";
import { TauriPlaybackGateway } from "../features/media/infrastructure/tauri-playback-gateway";
import { MixerStore } from "../features/mixer/application/mixer-store";
import { TauriAudioGateway } from "../features/mixer/infrastructure/tauri-audio-gateway";
import { NotificationCenter } from "../features/notifications/application/notification-center";
import { TimerSource } from "../features/timer/application/timer-source";
import { UsageStore } from "../features/usage/application/usage-store";
import { TauriUsageGateway } from "../features/usage/infrastructure/tauri-usage-gateway";
import {
  agentTimings,
  barSizes,
  boardCatalog,
  defaultBoards,
  defaultLayout,
  islandFrame,
  islandTimings,
  pauseTimeoutMs,
  timerDefaults,
  usageIntervals,
} from "./config";
import { boardExpandedSize } from "./expanded-size";

export interface App {
  readonly controller: IslandController;
  readonly boards: BoardStore;
  readonly mixer: MixerStore;
  readonly timer: TimerSource;
  readonly agents: AgentSource;
  readonly agentSetup: AgentSetup;
  readonly usage: UsageStore;
  readonly notifications: NotificationCenter;
  readonly now: Accessor<number>;
  dispose(): void;
}

export const compose = (): App => {
  const clock = new SystemClock();
  const scheduler = new SystemScheduler();
  const channel = new InMemoryActivityChannel();
  const notifications = new NotificationCenter(clock);
  const boards = new BoardStore({
    repository: new LocalStorageBoardRepository(),
    catalog: boardCatalog,
    defaults: defaultBoards,
  });
  const nowPlaying = new NowPlayingSource({
    playback: new TauriPlaybackGateway(),
    publisher: channel,
    scheduler,
    pauseTimeoutMs,
  });
  const mixer = new MixerStore(new TauriAudioGateway());
  const timer = new TimerSource({
    publisher: channel,
    scheduler,
    clock,
    notifier: notifications,
    ...timerDefaults,
  });
  const agents = new AgentSource({
    publisher: channel,
    scheduler,
    clock,
    gateway: new TauriAgentGateway(),
    ...agentTimings,
  });
  const agentSetup = new AgentSetup(new TauriConfigFiles());
  const usage = new UsageStore({
    gateway: new TauriUsageGateway(),
    scheduler,
    ...usageIntervals,
  });
  const controller = new IslandController({
    feed: channel,
    surface: new TauriIslandSurface(),
    displays: new TauriDisplayGateway(),
    desktop: new TauriDesktopGateway(),
    reducedMotion,
    layouts: new StaticLayoutProvider(defaultLayout),
    scheduler,
    sizes: barSizes,
    expandedSize: boardExpandedSize(boards),
    timings: islandTimings,
    frame: islandFrame,
  });
  const [now, setNow] = createSignal(clock.now());
  const ticking = setInterval(() => setNow(clock.now()), 1000);

  const stopDrafting = controller.subscribe(({ customizing }) => {
    if (customizing) boards.beginDraft();
    else boards.discard();
  });

  void controller.start();
  void mixer.start();
  void nowPlaying.start();
  timer.start();
  void agents.start();
  void agentSetup.check();

  return {
    controller,
    boards,
    mixer,
    timer,
    agents,
    agentSetup,
    usage,
    notifications,
    now,
    dispose: () => {
      clearInterval(ticking);
      stopDrafting();
      nowPlaying.dispose();
      mixer.dispose();
      timer.dispose();
      agents.dispose();
      usage.dispose();
      controller.dispose();
    },
  };
};
