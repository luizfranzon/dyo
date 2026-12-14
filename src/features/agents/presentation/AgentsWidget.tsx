import { For, from, Match, Show, Switch } from "solid-js";

import type { AgentSetup, SetupState } from "../application/agent-setup";
import type { AgentRow, AgentSource } from "../application/agent-source";
import { AGENT_NAMES } from "../domain/agent-event";
import type { AgentStatus } from "../domain/agent-session";

import "./agents.css";

const VISIBLE_ROWS = 3;

const STATUS: Record<AgentStatus, { label: string; icon: string }> = {
  waiting: { label: "Pendente", icon: "arrow_outward" },
  working: { label: "Trabalhando", icon: "progress_activity" },
  done: { label: "Concluído", icon: "check_circle" },
  failed: { label: "Falhou", icon: "error" },
  idle: { label: "Parado", icon: "pending" },
};

const Row = (props: { row: AgentRow; onOpen: () => void }) => (
  <button
    type="button"
    class="agent-row"
    data-status={props.row.status}
    disabled={!props.row.canOpen}
    title={`${AGENT_NAMES[props.row.agent]} · ${props.row.project}`}
    onClick={() => props.onOpen()}
  >
    <span class="icon agent-logo" data-icon={props.row.agent} />
    <span class="agent-name">{AGENT_NAMES[props.row.agent]} ·</span>
    <span class="agent-project">{props.row.project}</span>
    <span class="agent-status">
      {STATUS[props.row.status].label}
      <span class="icon" data-icon={STATUS[props.row.status].icon} />
    </span>
  </button>
);

export const AgentsWidget = (props: { agents: AgentSource; setup: AgentSetup }) => {
  const rows = from<readonly AgentRow[]>((set) =>
    props.agents.subscribe((next) => set(() => next)),
  );
  const setup = from<SetupState>((set) => props.setup.subscribe((next) => set(() => next)));
  const list = () => rows() ?? [];
  const unconfigured = () => setup() === "missing" || setup() === "failed";

  return (
    <div class="agents-widget">
      <div class="agents-header">
        <span>AGENTES DE IA</span>
        <Show when={list().length > 0}>
          <span class="agents-count">
            {list().length === 1 ? "1 SESSÃO" : `${list().length} SESSÕES`}
          </span>
        </Show>
      </div>
      <Switch>
        <Match when={list().length > 0}>
          <For each={list().slice(0, VISIBLE_ROWS)}>
            {(row) => <Row row={row} onOpen={() => void props.agents.open(row.key)} />}
          </For>
        </Match>
        <Match when={unconfigured()}>
          <strong class="agents-title">
            {setup() === "failed" ? "Não foi possível configurar" : "Integração não configurada"}
          </strong>
          <span class="agents-hint">
            {setup() === "failed" ? "Nada foi apagado." : "A Dyo ainda não recebe as sessões."}
          </span>
          <button type="button" class="agents-action" onClick={() => void props.setup.configure()}>
            {setup() === "failed" ? "Tentar novamente" : "Configurar"}
            <span class="icon" data-icon={setup() === "failed" ? "refresh" : "arrow_outward"} />
          </button>
        </Match>
        <Match when={setup() === "ready"}>
          <span class="icon agents-empty" data-icon="smart_toy" />
          <strong class="agents-title">Nenhum agente ativo</strong>
          <span class="agents-hint">As sessões aparecem aqui sozinhas.</span>
        </Match>
      </Switch>
    </div>
  );
};
