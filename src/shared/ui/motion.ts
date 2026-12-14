import { animate, type DOMKeyframesDefinition } from "motion";

export const reducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const springs = {
  island: { type: "spring", visualDuration: 0.35, bounce: 0 },
  snappy: { type: "spring", visualDuration: 0.25, bounce: 0.18 },
  glide: { type: "spring", visualDuration: 0.4, bounce: 0.05 },
} as const;

const ENTER_S = 0.25;
export const EXIT_S = 0.09;
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export interface EnterOptions {
  readonly delay?: number;
  readonly y?: number;
  readonly x?: number;
  readonly scale?: number;
  readonly blur?: number;
}

export const enter = (element: Element, options: EnterOptions = {}): Promise<void> => {
  if (reducedMotion()) return Promise.resolve();

  const { delay = 0, x = 0, y = 0, scale = 1, blur = 0 } = options;

  return animate(
    element,
    {
      opacity: [0, 1],
      x: [x, 0],
      y: [y, 0],
      scale: [scale, 1],
      filter: [`blur(${blur}px)`, "none"],
    },
    { duration: ENTER_S, delay, ease: EASE_OUT },
  ).then(() => settle(element));
};

const settle = (element: Element): void => {
  if (typeof HTMLElement === "undefined" || !(element instanceof HTMLElement)) return;

  for (const property of ["filter", "transform", "opacity"]) {
    element.style.removeProperty(property);
  }
};

export const exit = (
  element: Element,
  options: Omit<EnterOptions, "delay"> = {},
): Promise<void> => {
  if (reducedMotion()) return Promise.resolve();

  const { x = 0, y = 0, scale = 1, blur = 0 } = options;

  return animate(
    element,
    { opacity: 0, x, y, scale, filter: `blur(${blur}px)` },
    { duration: EXIT_S, ease: "easeIn" },
  ).then(() => undefined);
};

export const stagger = (
  elements: readonly Element[],
  options: EnterOptions & { readonly step?: number } = {},
): Promise<void> => {
  const { step = 0.03, delay = 0, ...rest } = options;

  return Promise.all(
    elements.map((element, index) => enter(element, { ...rest, delay: delay + index * step })),
  ).then(() => undefined);
};

export const spring = (
  element: Element,
  keyframes: DOMKeyframesDefinition,
  kind: keyof typeof springs = "snappy",
) => animate(element, keyframes, reducedMotion() ? { duration: 0 } : springs[kind]);
