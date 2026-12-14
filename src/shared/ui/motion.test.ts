import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const animate = vi.fn<(...args: unknown[]) => Promise<void>>(() => Promise.resolve());
vi.mock("motion", () => ({ animate }));

const { enter, exit, reducedMotion, spring, springs, stagger } = await import("./motion");

const element = {} as Element;

const setReduced = (reduced: boolean) => {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
};

beforeEach(() => animate.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("motion", () => {
  it("lê a preferência de movimento reduzido e tolera a falta de window", () => {
    expect(reducedMotion()).toBe(false);
    setReduced(true);
    expect(reducedMotion()).toBe(true);
  });

  it("entra com opacidade, deslocamento e desfoque, a partir de zero", async () => {
    setReduced(false);
    await enter(element, { y: 6, blur: 4, delay: 0.1 });

    const [target, keyframes, options] = animate.mock.calls[0]!;
    expect(target).toBe(element);
    expect(keyframes).toMatchObject({
      opacity: [0, 1],
      y: [6, 0],
      filter: ["blur(4px)", "none"],
    });
    expect(options).toMatchObject({ duration: 0.25, delay: 0.1 });
  });

  it("conclui a limpeza da entrada antes de iniciar outra animação", async () => {
    setReduced(false);
    const removeProperty = vi.fn<(property: string) => void>();
    class TestElement {
      style = { removeProperty };
    }
    const nextFrame = vi.fn<typeof requestAnimationFrame>();
    vi.stubGlobal("HTMLElement", TestElement);
    vi.stubGlobal("requestAnimationFrame", nextFrame);

    await enter(new TestElement() as unknown as Element, { scale: 0.96, blur: 6 });

    expect(removeProperty.mock.calls).toEqual([["filter"], ["transform"], ["opacity"]]);
    expect(nextFrame).not.toHaveBeenCalled();
  });

  it("sai rapidamente para o estado pedido", async () => {
    setReduced(false);
    await exit(element, { x: -12 });

    expect(animate.mock.calls[0]?.[1]).toMatchObject({ opacity: 0, x: -12 });
    expect(animate.mock.calls[0]?.[2]).toMatchObject({ duration: 0.09 });
  });

  it("escalona as peças pelo passo", async () => {
    setReduced(false);
    await stagger([element, element, element], { step: 0.05, delay: 0.1 });

    const delays = animate.mock.calls.map((call) => (call[2] as { delay: number }).delay);
    expect(delays.map((delay) => Number(delay.toFixed(2)))).toEqual([0.1, 0.15, 0.2]);
  });

  it("usa a mola pedida e fica instantâneo com movimento reduzido", async () => {
    setReduced(false);
    void spring(element, { x: 10 }, "glide");
    expect(animate.mock.calls[0]?.[2]).toBe(springs.glide);

    setReduced(true);
    void spring(element, { x: 10 });
    expect(animate.mock.calls[1]?.[2]).toEqual({ duration: 0 });

    await enter(element);
    await exit(element);
    expect(animate).toHaveBeenCalledTimes(2);
  });
});
