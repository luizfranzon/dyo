export const hoverTraceEnabled = (): boolean =>
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.sessionStorage.getItem("dyo:hover-trace") === "1";

export const traceHover = (event: string, detail: object = {}): void => {
  if (!hoverTraceEnabled()) return;

  const timeMs = performance.now();
  console.debug("[dyo:hover]", {
    event,
    timeMs,
    epochMs: performance.timeOrigin + timeMs,
    ...detail,
  });
};
