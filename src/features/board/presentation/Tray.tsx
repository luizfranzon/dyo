import { spring } from "@shared/ui/motion";
import { createEffect, createSignal, For, on } from "solid-js";

import type { ItemKind, ItemSpec } from "../domain/board";

const ITEM_WIDTH = 80;
const VISIBLE = 5;
const THRESHOLD = 6;
const LIFT = 28;

export interface TrayProps {
  readonly specs: readonly ItemSpec[];
  readonly canAdd: (spec: ItemSpec) => boolean;
  readonly onPick: (kind: ItemKind) => void;
  readonly onLift: (spec: ItemSpec, from: DOMRect, event: PointerEvent) => void;
  readonly onCancel: () => void;
  readonly onDone: () => void;
}

export const Tray = (props: TrayProps) => {
  let track: HTMLDivElement;
  const [offset, setOffset] = createSignal(0);
  const last = () => Math.max(props.specs.length - VISIBLE, 0);
  const clampOffset = (value: number) => Math.min(Math.max(value, 0), last());
  let dragging = false;

  createEffect(
    on(offset, (value, previous) => {
      if (previous === undefined || dragging) return;
      void spring(track, { x: -value * ITEM_WIDTH }, "glide");
    }),
  );

  const step = (delta: number) => setOffset(clampOffset(offset() + delta));

  const settle = (target: number) => {
    const next = clampOffset(target);
    dragging = false;
    setOffset(next);
    void spring(track, { x: -next * ITEM_WIDTH }, "glide");
  };

  const press = (spec: ItemSpec, event: PointerEvent) => {
    if (event.button !== 0) return;

    const tile = event.currentTarget as HTMLElement;
    const start = { x: event.clientX, y: event.clientY };
    let mode: "undecided" | "scroll" = "undecided";

    let moved = false;

    const move = (next: PointerEvent) => {
      const dx = next.clientX - start.x;
      const up = start.y - next.clientY;
      moved ||= Math.hypot(dx, up) > THRESHOLD;

      const rising = up > THRESHOLD && (up * 3 > Math.abs(dx) || last() === 0);
      if (props.canAdd(spec) && ((mode === "undecided" && rising) || up > LIFT)) {
        if (mode === "scroll") settle(offset());
        stop();
        props.onLift(spec, tile.getBoundingClientRect(), next);

        return;
      }
      if (mode === "undecided" && Math.abs(dx) > THRESHOLD && last() > 0) mode = "scroll";

      if (mode === "scroll") {
        dragging = true;
        const raw = offset() * ITEM_WIDTH - dx;
        const max = last() * ITEM_WIDTH;
        const resisted = raw < 0 ? raw / 3 : raw > max ? max + (raw - max) / 3 : raw;
        track.style.transform = `translateX(${-resisted}px)`;
      }
    };

    const up = (next: PointerEvent) => {
      stop();
      if (!moved && props.canAdd(spec)) props.onPick(spec.kind);
      if (mode !== "scroll") return;

      settle(Math.round((offset() * ITEM_WIDTH - (next.clientX - start.x)) / ITEM_WIDTH));
    };

    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div class="tray" data-piece>
      <div class="carousel">
        <button
          type="button"
          class="arrow"
          aria-label="Widgets anteriores"
          disabled={offset() === 0}
          onClick={() => step(-1)}
        >
          <span class="icon" data-icon="chevron_left" />
        </button>
        <div
          class="viewport"
          onWheel={(event) => {
            const delta =
              Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
            if (delta !== 0) step(Math.sign(delta));
          }}
        >
          <div
            ref={(node) => {
              track = node;
            }}
            class="options"
          >
            <For each={props.specs}>
              {(spec) => (
                <button
                  type="button"
                  class="option"
                  data-tone={spec.tone}
                  aria-label={spec.label}
                  aria-disabled={!props.canAdd(spec)}
                  title={
                    props.canAdd(spec) ? `Arraste ${spec.label} para a grade` : "Não cabe agora"
                  }
                  onPointerDown={(event) => press(spec, event)}
                  onClick={(event) => {
                    if (event.detail === 0 && props.canAdd(spec)) props.onPick(spec.kind);
                  }}
                >
                  <span class="option-tile">
                    <span class="icon" data-icon={spec.icon ?? "grid_view"} />
                  </span>
                  <span class="option-label">{spec.label}</span>
                </button>
              )}
            </For>
          </div>
        </div>
        <button
          type="button"
          class="arrow"
          aria-label="Próximos widgets"
          disabled={offset() >= last()}
          onClick={() => step(1)}
        >
          <span class="icon" data-icon="chevron_right" />
        </button>
      </div>
      <span class="tray-divider" aria-hidden="true" />
      <button
        type="button"
        class="cancel"
        aria-label="Cancelar"
        title="Cancelar"
        onClick={() => props.onCancel()}
      >
        <span class="icon" data-icon="close" />
      </button>
      <button type="button" class="done" onClick={() => props.onDone()}>
        Concluir
      </button>
    </div>
  );
};
