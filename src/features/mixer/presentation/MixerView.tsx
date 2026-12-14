import { reducedMotion } from "@shared/ui/motion";
import { animate } from "motion";
import { createMemo, For, from, Match, Switch } from "solid-js";
import { TransitionGroup } from "solid-transition-group";

import type { MixerState, MixerStore } from "../application/mixer-store";
import { type AppKey, type AudioApp, percent, volumeIcon } from "../domain/audio-app";
import { appearanceOf } from "./app-appearance";

import "./mixer.css";

const KEY_STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -10,
  PageUp: 10,
  Home: -100,
  End: 100,
};

const MixerRow = (props: { app: AudioApp; store: MixerStore }) => {
  const look = () => appearanceOf(props.app.key);
  const value = () => percent(props.app.volume);
  const set = (volume: number) => props.store.setVolume(props.app.key, volume);

  const setFrom = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const rail = event.currentTarget.firstElementChild!.getBoundingClientRect();
    set((event.clientX - rail.left) / rail.width);
  };

  return (
    <>
      <span class="icon app-icon" data-icon={look().icon} />
      <span class="app-name" title={props.app.name}>
        {props.app.name}
      </span>
      <div
        class="volume"
        role="slider"
        tabindex="0"
        aria-label={`Volume de ${props.app.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value()}
        aria-valuetext={props.app.muted ? `${value()}%, mudo` : `${value()}%`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;

          event.currentTarget.setPointerCapture?.(event.pointerId);
          event.currentTarget.dataset["dragging"] = "";
          setFrom(event);
        }}
        onPointerMove={(event) => {
          if ("dragging" in event.currentTarget.dataset) setFrom(event);
        }}
        onLostPointerCapture={(event) => delete event.currentTarget.dataset["dragging"]}
        onPointerUp={(event) => delete event.currentTarget.dataset["dragging"]}
        onKeyDown={(event) => {
          const step = KEY_STEPS[event.key];
          if (step === undefined) return;

          event.preventDefault();
          set((value() + step) / 100);
        }}
      >
        <span class="rail">
          <span class="level" style={{ width: `${value()}%` }} />
          <span class="knob" style={{ left: `${value()}%` }} />
        </span>
      </div>
      <output class="percent">{value()}%</output>
      <button
        type="button"
        class="mute"
        aria-label={
          props.app.muted ? `Reativar o som de ${props.app.name}` : `Silenciar ${props.app.name}`
        }
        title={props.app.muted ? "Reativar o som" : "Silenciar"}
        onClick={() => props.store.toggleMuted(props.app.key)}
      >
        <span class="icon" data-icon={volumeIcon(props.app)} />
      </button>
    </>
  );
};

const Loading = () => (
  <div class="mixer-loading" role="status" aria-label="Carregando o mixer" data-piece>
    <For each={[0, 1, 2, 3]}>
      {() => (
        <div class="mixer-row">
          <span class="skeleton dot" />
          <span class="skeleton line" />
          <span class="skeleton bar" />
          <span class="skeleton line short" />
        </div>
      )}
    </For>
  </div>
);

export const MixerView = (props: { store: MixerStore }) => {
  const state = from<MixerState>((set) => props.store.subscribe((next) => set(() => next)));
  const status = () => state()?.status ?? "loading";
  const apps = createMemo((): readonly AudioApp[] => {
    const current = state();

    return current?.status === "ready" ? current.apps : [];
  });
  const keys = createMemo(() => apps().map((app) => app.key));

  const row = (key: AppKey) => {
    const app = createMemo<AudioApp>(
      (last) => apps().find((candidate) => candidate.key === key) ?? last,
      apps().find((candidate) => candidate.key === key)!,
    );

    return (
      <li class="mixer-row" data-piece data-muted={app().muted} data-tone={appearanceOf(key).tone}>
        <MixerRow app={app()} store={props.store} />
      </li>
    );
  };

  return (
    <div class="mixer">
      <Switch>
        <Match when={status() === "loading"}>
          <Loading />
        </Match>
        <Match when={status() === "failed"}>
          <div class="mixer-notice failed" role="alert" data-piece>
            <span class="icon" data-icon="error" />
            <strong>Não foi possível acessar o áudio</strong>
            <button type="button" class="retry" onClick={() => void props.store.retry()}>
              Tentar novamente
            </button>
          </div>
        </Match>
        <Match when={keys().length === 0}>
          <div class="mixer-notice" data-piece>
            <span class="icon" data-icon="volume_up" />
            <strong>Nenhum aplicativo com áudio</strong>
            <span>Inicie a reprodução em um aplicativo para ajustar o volume.</span>
          </div>
        </Match>
        <Match when={true}>
          <ul aria-label="Volume por aplicativo">
            <TransitionGroup
              onEnter={(element, done) => {
                if (reducedMotion()) return done();
                void animate(element, { opacity: [0, 1], y: [8, 0] }, { duration: 0.22 }).then(
                  done,
                );
              }}
              onExit={(element, done) => {
                if (reducedMotion()) return done();
                void animate(element, { opacity: 0, x: 16 }, { duration: 0.14 }).then(done);
              }}
            >
              <For each={keys()}>{row}</For>
            </TransitionGroup>
          </ul>
        </Match>
      </Switch>
    </div>
  );
};
