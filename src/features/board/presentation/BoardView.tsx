import { reducedMotion, spring, springs } from "@shared/ui/motion";
import { animate } from "motion";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  on,
  onCleanup,
  Show,
} from "solid-js";
import { TransitionGroup } from "solid-transition-group";

import { type Board, canAdd, freeColumns, type ItemKind, type ItemSpec } from "../domain/board";
import { Tray } from "./Tray";

import "./board.css";

export const COLUMN_WIDTH = 96;
export const COLUMN_GAP = 8;
const EMPTY_COLUMNS = 4;

export interface BoardViewProps {
  readonly board: Board;
  readonly specs: readonly ItemSpec[];
  readonly customizing: boolean;
  readonly renderItem: (kind: ItemKind) => JSX.Element;
  readonly onAdd: (kind: ItemKind, index?: number) => void;
  readonly onRemove: (kind: ItemKind) => void;
  readonly onMove: (kind: ItemKind, index: number) => void;
  readonly onResize: (kind: ItemKind, columns: number) => void;
  readonly onCustomize: () => void;
  readonly onCancel: () => void;
  readonly onDone: () => void;
}

const widthOf = (columns: number) => `${columns * COLUMN_WIDTH + (columns - 1) * COLUMN_GAP}px`;

interface Ghost {
  readonly spec: ItemSpec;
  readonly from: DOMRect;
}

const inside = (event: PointerEvent, element: Element) => {
  const { left, right, top, bottom } = element.getBoundingClientRect();

  return (
    event.clientX >= left &&
    event.clientX <= right &&
    event.clientY >= top &&
    event.clientY <= bottom
  );
};

export const BoardView = (props: BoardViewProps) => {
  let root: HTMLDivElement;
  let row: HTMLDivElement;
  let ghostElement: HTMLDivElement | undefined;
  let stopDrag: (() => void) | undefined;

  const kinds = createMemo(() => props.board.map((item) => item.kind));
  const columnsOf = (kind: ItemKind) =>
    props.board.find((item) => item.kind === kind)?.columns ?? 1;
  const specOf = (kind: ItemKind) => props.specs.find((spec) => spec.kind === kind);
  const free = () => freeColumns(props.board);
  const catalog = () => props.specs.filter((spec) => spec.removable);
  const [ghost, setGhost] = createSignal<Ghost | null>(null);
  const [over, setOver] = createSignal(false);
  const [lifted, setLifted] = createSignal<ItemKind | null>(null);

  const indexAt = (x: number, dragged?: ItemKind): number =>
    [...row.querySelectorAll<HTMLElement>("[data-kind]")].filter((element) => {
      const { left, width } = element.getBoundingClientRect();

      return element.dataset["kind"] !== dragged && left + width / 2 < x;
    }).length;

  const track = (move: (event: PointerEvent) => void, drop?: (event: PointerEvent) => void) => {
    stopDrag?.();

    const up = (event: PointerEvent) => {
      stopDrag?.();
      drop?.(event);
    };
    stopDrag = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      stopDrag = undefined;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  onCleanup(() => stopDrag?.());

  let positions = new Map<string, number>();
  const measure = () =>
    new Map(
      [...row.querySelectorAll<HTMLElement>("[data-kind]")].map((element) => [
        element.dataset["kind"]!,
        element.offsetLeft,
      ]),
    );
  createEffect(
    on(kinds, () => {
      const next = measure();
      if (!reducedMotion()) {
        for (const element of row.querySelectorAll<HTMLElement>("[data-kind]")) {
          const kind = element.dataset["kind"]!;
          const before = positions.get(kind);
          const after = next.get(kind);
          if (before === undefined || after === undefined || before === after) continue;

          void animate(element, { x: [before - after, 0] }, springs.snappy);
        }
      }
      positions = next;
    }),
  );

  const startMove = (kind: ItemKind, event: PointerEvent) => {
    if (!props.customizing || event.button !== 0) return;

    event.preventDefault();
    const element = event.currentTarget as HTMLElement;
    setLifted(kind);
    void spring(element, { scale: 1.03 });

    track(
      (next) => props.onMove(kind, indexAt(next.clientX, kind)),
      () => {
        setLifted(null);
        void spring(element, { scale: 1 });
      },
    );
  };

  const startResize = (kind: ItemKind, event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();

    const left = (event.currentTarget as HTMLElement).parentElement!.getBoundingClientRect().left;
    track((next) => {
      const columns = Math.round((next.clientX - left + COLUMN_GAP) / (COLUMN_WIDTH + COLUMN_GAP));
      props.onResize(kind, Math.max(columns, 1));
    });
  };

  const lift = (spec: ItemSpec, from: DOMRect, event: PointerEvent) => {
    setGhost({ spec, from });
    const base = root.getBoundingClientRect();
    const place = (pointer: PointerEvent, kind: "snappy" | "glide" = "snappy") => {
      if (!ghostElement) return;
      void spring(
        ghostElement,
        {
          x: pointer.clientX - base.left - 84,
          y: pointer.clientY - base.top - 30,
          rotate: -6,
          scale: 1,
        },
        kind,
      );
    };

    queueMicrotask(() => {
      if (!ghostElement) return;
      void animate(
        ghostElement,
        { x: from.left - base.left, y: from.top - base.top, scale: 0.8, rotate: 0 },
        { duration: 0 },
      );
      place(event);
    });

    track(
      (next) => {
        place(next);
        setOver(inside(next, row));
      },
      (drop) => {
        const landed = inside(drop, row);
        setOver(false);
        if (landed) props.onAdd(spec.kind, indexAt(drop.clientX));

        const element = ghostElement;
        if (!element || reducedMotion()) {
          setGhost(null);

          return;
        }

        const target = landed
          ? { scale: 0.6, opacity: 0, rotate: 0 }
          : { x: from.left - base.left, y: from.top - base.top, scale: 0.8, rotate: 0, opacity: 0 };
        void animate(element, target, { ...springs.snappy, bounce: 0 }).then(() => setGhost(null));
      },
    );
  };

  const empty = () => !props.customizing && props.board.length === 0;

  return (
    <div
      ref={(node) => {
        root = node;
      }}
      class="board"
      classList={{ customizing: props.customizing, placing: ghost() !== null }}
    >
      <div
        ref={(node) => {
          row = node;
        }}
        class="row"
      >
        <TransitionGroup
          onEnter={(element, done) => {
            if (reducedMotion()) return done();
            void animate(element, { opacity: [0, 1], scale: [0.92, 1] }, springs.snappy).then(done);
          }}
          onExit={(element, done) => {
            if (reducedMotion()) return done();
            void animate(
              element,
              { opacity: 0, scale: 0.92, width: 0, marginRight: -COLUMN_GAP },
              { duration: 0.22, ease: [0.4, 0, 0.2, 1] },
            ).then(done);
          }}
        >
          <For each={kinds()}>
            {(kind, index) => (
              <div
                class="board-item"
                classList={{ lifted: lifted() === kind, last: index() === kinds().length - 1 }}
                data-kind={kind}
                data-piece
                style={{ width: widthOf(columnsOf(kind)) }}
                onPointerDown={(event) => startMove(kind, event)}
              >
                <div class="board-content">{props.renderItem(kind)}</div>
                <Show when={props.customizing}>
                  <Show when={specOf(kind)?.removable}>
                    <button
                      type="button"
                      class="remove"
                      aria-label={`Tirar ${specOf(kind)?.label}`}
                      title={`Tirar ${specOf(kind)?.label}`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => props.onRemove(kind)}
                    >
                      <span class="icon" data-icon="close_bold" />
                    </button>
                  </Show>
                  <div
                    class="resize-handle"
                    role="slider"
                    aria-label={`Largura de ${specOf(kind)?.label}`}
                    aria-valuenow={columnsOf(kind)}
                    aria-valuemin={specOf(kind)?.minColumns}
                    aria-valuemax={specOf(kind)?.maxColumns}
                    aria-valuetext={`${columnsOf(kind)} colunas`}
                    tabindex="0"
                    onPointerDown={(event) => startResize(kind, event)}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowLeft") props.onResize(kind, columnsOf(kind) - 1);
                      if (event.key === "ArrowRight") props.onResize(kind, columnsOf(kind) + 1);
                    }}
                  >
                    <span class="icon" data-icon="unfold_more" />
                  </div>
                </Show>
              </div>
            )}
          </For>
          <Show when={props.customizing && free() > 0}>
            <div
              class="slot"
              classList={{ over: over() }}
              data-piece
              style={{ width: widthOf(free()) }}
            >
              <span class="icon" data-icon="add_circle" />
              <strong>{over() ? "Solte aqui" : "Arraste um widget"}</strong>
              <span>{free() === 1 ? "1 coluna" : `${free()} colunas`}</span>
            </div>
          </Show>
          <Show when={empty()}>
            <div class="empty-board" data-piece style={{ width: widthOf(EMPTY_COLUMNS) }}>
              <span class="icon" data-icon="grid_view" />
              <strong>Nenhum widget</strong>
              <button type="button" class="add" onClick={() => props.onCustomize()}>
                Adicionar widget
              </button>
            </div>
          </Show>
        </TransitionGroup>
      </div>
      <Show when={props.customizing}>
        <Tray
          specs={catalog()}
          canAdd={(spec) => canAdd(props.board, spec)}
          onPick={(kind) => props.onAdd(kind)}
          onLift={lift}
          onCancel={() => props.onCancel()}
          onDone={() => props.onDone()}
        />
      </Show>
      <Show when={ghost()}>
        {(current) => (
          <div
            ref={(node) => {
              ghostElement = node;
            }}
            class="ghost"
            data-tone={current().spec.tone}
            aria-hidden="true"
          >
            <span class="icon" data-icon={current().spec.icon ?? "grid_view"} />
            {current().spec.label}
          </div>
        )}
      </Show>
    </div>
  );
};
