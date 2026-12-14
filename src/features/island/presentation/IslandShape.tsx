import { traceHover } from "@shared/ui/hover-trace";
import { createEffect, createMemo, type JSX, on, onCleanup } from "solid-js";

import type { IslandViewModel } from "../application/island-controller";
import type { Size } from "../domain/display";
import { resize } from "./motion";

export interface IslandShapeProps {
  readonly model: IslandViewModel;
  readonly onPointerEnter: () => void;
  readonly onPointerLeave: () => void;
  readonly onClick: () => void;
  readonly onResized: () => Promise<Size | null>;
  readonly children: (afterResize: () => Promise<void>) => JSX.Element;
}

const waitForViewport = ({ width, height }: Size): Promise<void> =>
  new Promise((resolve) => {
    let frame = 0;
    let matchingFrames = 0;
    const finish = (source: "viewport" | "timeout") => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      traceHover("window:viewport-ready", { source, width, height });
      resolve();
    };
    const timeout = setTimeout(() => finish("timeout"), 250);
    const check = () => {
      const scale = window.devicePixelRatio;
      const matches =
        Math.abs(window.innerWidth * scale - width) <= scale &&
        Math.abs(window.innerHeight * scale - height) <= scale;
      matchingFrames = matches ? matchingFrames + 1 : 0;
      if (matchingFrames === 2) {
        finish("viewport");
        return;
      }
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
  });

export const IslandShape = (props: IslandShapeProps) => {
  let element: HTMLDivElement;
  let animation: ReturnType<typeof resize> | undefined;
  let latest = 0;
  let ready = Promise.resolve();

  const width = createMemo(() => props.model.size.width);
  const height = createMemo(() => props.model.size.height);

  createEffect(
    on([width, height], ([toWidth, toHeight], previous) => {
      if (!previous) {
        element.style.width = `${toWidth}px`;
        element.style.height = `${toHeight}px`;

        return;
      }

      const current = ++latest;
      traceHover("shape:resize-start", { width: toWidth, height: toHeight });
      animation = resize(element, toWidth, toHeight);
      ready = Promise.resolve(animation).then(async () => {
        traceHover("shape:resize-end", { superseded: current !== latest });
        if (current !== latest) return;

        const viewport = await props.onResized();
        if (viewport && current === latest) await waitForViewport(viewport);
      });
    }),
  );

  onCleanup(() => {
    latest++;
    animation?.stop();
  });

  return (
    <div class="island-frame" style={{ "--flare": `${props.model.flare}px` }}>
      <span class="fillet start" aria-hidden="true" />
      <div
        ref={(node) => {
          element = node;
        }}
        class="island"
        data-mode={props.model.mode}
        onPointerEnter={() => props.onPointerEnter()}
        onPointerLeave={() => props.onPointerLeave()}
        onClick={() => props.onClick()}
      >
        {props.children(() => ready)}
      </div>
      <span class="fillet end" aria-hidden="true" />
    </div>
  );
};
