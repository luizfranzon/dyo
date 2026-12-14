import { hoverTraceEnabled, traceHover } from "@shared/ui/hover-trace";
import { type EnterOptions, enter, EXIT_S, exit, reducedMotion } from "@shared/ui/motion";
import { animate } from "motion";

export const resize = (element: HTMLElement, width: number, height: number) =>
  animate(
    element,
    { width: `${width}px`, height: `${height}px` },
    reducedMotion() ? { duration: 0 } : { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
  );

const pin = (element: Element): void => {
  if (!(element instanceof HTMLElement)) return;

  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = element;
  Object.assign(element.style, {
    position: "absolute",
    left: `${offsetLeft}px`,
    top: `${offsetTop}px`,
    width: `${offsetWidth}px`,
    height: `${offsetHeight}px`,
    pointerEvents: "none",
  });
};

export interface CrossfadeOptions {
  readonly enter?: EnterOptions;
  readonly exit?: Omit<EnterOptions, "delay">;
}

const traceFrames = (pane: Element, veil: HTMLElement): void => {
  const end = performance.now() + 650;
  let previous = "";
  const sample = () => {
    const content = pane.firstElementChild;
    if (!pane.isConnected || !content || performance.now() > end) return;

    const { opacity, transform, filter } = getComputedStyle(content);
    const { x, y, width, height } = content.getBoundingClientRect();
    const state = {
      opacity,
      transform,
      filter,
      x,
      y,
      width,
      height,
      veil: getComputedStyle(veil).opacity,
    };
    const signature = JSON.stringify(state);
    if (signature !== previous) {
      traceHover("content:frame", { element: content.className, ...state });
      previous = signature;
    }
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
};

export const modeTransition = (
  afterResize: () => Promise<void>,
  usesStableViewport: () => boolean = () => false,
) => ({
  onBeforeEnter: (element: Element) => {
    const veil = element.querySelector<HTMLElement>(".mode-veil");
    element.removeAttribute("data-exiting");
    if (veil) veil.style.opacity = "1";
  },
  onEnter: (element: Element, done: () => void) => {
    const veil = element.querySelector<HTMLElement>(".mode-veil");
    if (!veil) return done();

    const closing = !element.firstElementChild?.classList.contains("expanded");
    const waitForResize = closing && !usesStableViewport();
    const reveal = async () => {
      if (waitForResize) {
        await afterResize();
        if (!element.isConnected || element.getAttribute("data-exiting") === "true") {
          done();
          return;
        }
      }

      traceHover("mode:reveal-start");
      if (hoverTraceEnabled()) traceFrames(element, veil);
      if (reducedMotion()) {
        veil.style.opacity = "0";
      } else {
        await animate(
          veil,
          { opacity: 0 },
          { duration: waitForResize ? 0.14 : 0.25, ease: "easeOut" },
        );
      }
      traceHover("mode:reveal-end");
      done();
    };
    void reveal();
  },
  onExit: (element: Element, done: () => void) => {
    const veil = element.querySelector<HTMLElement>(".mode-veil");
    if (!veil || reducedMotion()) return done();

    element.setAttribute("data-exiting", "true");
    traceHover("mode:cover-start");
    void animate(veil, { opacity: 1 }, { duration: EXIT_S, ease: "easeIn" }).then(() => {
      traceHover("mode:cover-end");
      done();
    });
  },
});

export const crossfade = (options: () => CrossfadeOptions = () => ({})) => ({
  onEnter: (element: Element, done: () => void) => {
    const settings = { delay: EXIT_S, ...options().enter };
    traceHover("content:enter-start", {
      element: element.className,
      delayMs: settings.delay * 1000,
    });
    void enter(element, settings).then(() => {
      traceHover("content:enter-end", { element: element.className });
      done();
    });
  },
  onExit: (element: Element, done: () => void) => {
    traceHover("content:exit-start", { element: element.className });
    pin(element);
    void exit(element, options().exit).then(() => {
      traceHover("content:exit-end", { element: element.className });
      done();
    });
  },
});
