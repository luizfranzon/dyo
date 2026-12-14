import { from, Match, Show, Switch } from "solid-js";

import type { SetupState } from "../features/agents/application/agent-setup";
import { AgentsWidget } from "../features/agents/presentation/AgentsWidget";
import type { BoardId, Boards, ItemKind } from "../features/board/domain/board";
import { BoardView } from "../features/board/presentation/BoardView";
import { ClockWidget } from "../features/clock/presentation/ClockWidget";
import { ActivitySlot } from "../features/island/presentation/ActivitySlot";
import type { TabContentProps } from "../features/island/presentation/IslandView";
import { MixerView } from "../features/mixer/presentation/MixerView";
import { NotificationList } from "../features/notifications/presentation/NotificationList";
import { TimerWidget } from "../features/timer/presentation/TimerWidget";
import { CombinedUsageWidget, UsageWidget } from "../features/usage/presentation/UsageWidgets";
import type { App } from "./compose";
import { itemKinds } from "./config";

export const createTabContent = (app: App) => (props: TabContentProps) => {
  const boards = from<Boards>((set) => app.boards.subscribe((next) => set(() => next)));
  const boardId = (): BoardId | null =>
    props.tab === "home" || props.tab === "widgets" ? props.tab : null;
  const setup = from<SetupState>((set) => app.agentSetup.subscribe((next) => set(() => next)));
  // Usage and agents are separate slices; only the app knows one enables the other.
  const configureClaude = () =>
    setup() === "missing" || setup() === "failed"
      ? () => void app.agentSetup.configure()
      : undefined;

  const renderItem = (kind: ItemKind) => (
    <Switch>
      <Match when={kind === itemKinds.activity}>
        <ActivitySlot model={props.model} controller={app.controller} />
      </Match>
      <Match when={kind === itemKinds.clock}>
        <ClockWidget now={app.now()} />
      </Match>
      <Match when={kind === itemKinds.timer}>
        <TimerWidget timer={app.timer} />
      </Match>
      <Match when={kind === itemKinds.agents}>
        <AgentsWidget agents={app.agents} setup={app.agentSetup} />
      </Match>
      <Match when={kind === itemKinds.claudeUsage}>
        <UsageWidget
          store={app.usage}
          now={app.now()}
          provider="claude"
          onConfigure={configureClaude()}
        />
      </Match>
      <Match when={kind === itemKinds.codexUsage}>
        <UsageWidget store={app.usage} now={app.now()} provider="codex" />
      </Match>
      <Match when={kind === itemKinds.aiUsage}>
        <CombinedUsageWidget store={app.usage} now={app.now()} onConfigure={configureClaude()} />
      </Match>
    </Switch>
  );

  return (
    <Show
      when={boardId()}
      keyed
      fallback={
        <Show
          when={props.tab === "mixer"}
          fallback={<NotificationList center={app.notifications} />}
        >
          <MixerView store={app.mixer} />
        </Show>
      }
    >
      {(id) => (
        <BoardView
          board={boards()?.[id] ?? []}
          specs={app.boards.specs(id)}
          customizing={props.model.customizing}
          renderItem={renderItem}
          onAdd={(kind, index) => app.boards.add(id, kind, index)}
          onRemove={(kind) => app.boards.remove(id, kind)}
          onMove={(kind, index) => app.boards.move(id, kind, index)}
          onResize={(kind, columns) => app.boards.resize(id, kind, columns)}
          onCustomize={() => app.controller.startCustomizing()}
          onCancel={() => app.controller.endCustomizing()}
          onDone={() => {
            app.boards.commit();
            app.controller.endCustomizing();
          }}
        />
      )}
    </Show>
  );
};
