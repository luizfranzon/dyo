import { type Accessor, For, from, Match, Show, Switch } from "solid-js";

import type { UsageState, UsageStore } from "../application/usage-store";
import {
  type Provider,
  staleAge,
  type Usage,
  untilReset,
  type UsageWindow,
  windowLabel,
} from "../domain/usage";

import "./usage.css";

const NAMES: Record<Provider, string> = { claude: "CLAUDE", codex: "CODEX" };

interface UsageProps {
  readonly store: UsageStore;
  readonly now: number;
  /** Present while Claude Code does not report to Dyo yet. */
  readonly onConfigure?: (() => void) | undefined;
}

const createUsage = (store: UsageStore): Accessor<UsageState | undefined> =>
  from<UsageState>((set) => store.subscribe((next) => set(() => next)));

const Header = (props: { provider: Provider; note: string }) => (
  <div class="usage-header">
    <span class="icon" data-icon={props.provider} />
    <strong>{NAMES[props.provider]}</strong>
    <span class="usage-note">{props.note}</span>
  </div>
);

const Meter = (props: { window: UsageWindow; now: number; compact: boolean }) => {
  const renewed = () => props.now >= props.window.resetsAt;
  const percent = () => Math.round(props.window.usedPercent);

  return (
    <div class="usage-meter" data-full={!renewed() && percent() >= 100}>
      <span class="usage-window">{windowLabel(props.window.minutes)}</span>
      <strong class="usage-percent">{renewed() ? "—" : `${percent()}%`}</strong>
      <span
        class="usage-track"
        role="meter"
        aria-label={`Uso em ${windowLabel(props.window.minutes)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={renewed() ? 0 : percent()}
      >
        <span
          class="usage-fill"
          style={{ transform: `scaleX(${renewed() ? 0 : Math.min(percent(), 100) / 100})` }}
        />
      </span>
      <span class="usage-reset">
        <span class="icon" data-icon="schedule" />
        {renewed()
          ? props.compact
            ? "nova"
            : "renovada"
          : untilReset(props.window.resetsAt - props.now)}
      </span>
    </div>
  );
};

interface Notice {
  readonly title: string;
  readonly hint?: string;
  readonly action?: { label: string; icon: string; run: () => void };
}

const noticeFor = (
  provider: Provider,
  usage: Usage,
  { store, onConfigure }: UsageProps,
): Notice | null => {
  switch (usage.status) {
    case "noData":
      return onConfigure
        ? {
            title: "Integração não configurada",
            action: { label: "Configurar", icon: "arrow_outward", run: onConfigure },
          }
        : { title: "Sem dados ainda", hint: "Abra uma sessão do Claude para ver o uso." };
    case "disconnected":
      return {
        title: "Conta desconectada",
        action: {
          label: "Conectar conta",
          icon: "arrow_outward",
          run: () => void store.connectCodex(),
        },
      };
    case "failed":
      return {
        title: "Não foi possível ler o uso",
        action: {
          label: "Tentar novamente",
          icon: "refresh",
          run: () => void store.retry(provider),
        },
      };
    case "unlimited":
      return { title: "Sem limite de assinatura", hint: "Esta conta usa chave de API." };
    default:
      return null;
  }
};

const Panel = (props: UsageProps & { provider: Provider; usage: Usage; combined: boolean }) => {
  const ready = () => (props.usage.status === "ready" ? props.usage : null);
  const age = () => {
    const current = ready();

    return current ? staleAge(current.readAt, props.now) : null;
  };

  return (
    <div class="usage-panel" data-provider={props.provider} data-stale={age() !== null}>
      <Header
        provider={props.provider}
        note={age()?.toUpperCase() ?? (props.combined ? "" : "USO")}
      />
      <Switch>
        <Match when={props.usage.status === "loading"}>
          <span class="usage-skeleton" role="status" aria-label="Lendo o uso" />
          <span class="usage-skeleton" aria-hidden="true" />
        </Match>
        <Match when={ready()}>
          {(current) => (
            <div class="usage-windows">
              <For each={current().windows}>
                {(window) => <Meter window={window} now={props.now} compact={props.combined} />}
              </For>
            </div>
          )}
        </Match>
        <Match when={noticeFor(props.provider, props.usage, props)}>
          {(notice) => (
            <>
              <strong class="usage-title">{notice().title}</strong>
              <Show when={notice().hint}>{(hint) => <span class="usage-hint">{hint()}</span>}</Show>
              <Show when={notice().action}>
                {(action) => (
                  <button type="button" class="usage-action" onClick={() => action().run()}>
                    {action().label}
                    <span class="icon" data-icon={action().icon} />
                  </button>
                )}
              </Show>
            </>
          )}
        </Match>
      </Switch>
    </div>
  );
};

export const UsageWidget = (props: UsageProps & { provider: Provider }) => {
  const state = createUsage(props.store);

  return (
    <div class="usage-widget">
      <Panel
        store={props.store}
        now={props.now}
        onConfigure={props.onConfigure}
        provider={props.provider}
        usage={state()?.[props.provider] ?? { status: "loading" }}
        combined={false}
      />
    </div>
  );
};

export const CombinedUsageWidget = (props: UsageProps) => {
  const state = createUsage(props.store);

  return (
    <div class="usage-widget combined">
      <For each={["claude", "codex"] as const}>
        {(provider) => (
          <Panel
            store={props.store}
            now={props.now}
            onConfigure={provider === "claude" ? props.onConfigure : undefined}
            provider={provider}
            usage={state()?.[provider] ?? { status: "loading" }}
            combined
          />
        )}
      </For>
    </div>
  );
};
