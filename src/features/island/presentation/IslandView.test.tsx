import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import { actionId, anActivity, sourceId } from "@shared/activity/testing/activity-fixtures";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { IslandController } from "../application/island-controller";
import {
  InMemoryDisplayGateway,
  InMemoryExpandedSize,
  InMemoryIslandSurface,
  InMemoryLayoutProvider,
} from "../application/testing/in-memory-ports";
import { ActivitySlot } from "./ActivitySlot";
import { IslandView } from "./IslandView";
import { modeTransition } from "./motion";

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: query.includes("reduced-motion") }) as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("mantém o Compact coberto até a nova largura da janela chegar ao WebView", async () => {
  let viewportReady!: () => void;
  const resized = new Promise<void>((resolve) => {
    viewportReady = resolve;
  });
  const { container } = render(() => (
    <div class="mode-pane">
      <div class="compact">Uma faixa</div>
      <div class="mode-veil" />
    </div>
  ));
  const pane = container.querySelector(".mode-pane")!;
  const veil = container.querySelector<HTMLElement>(".mode-veil")!;
  const transition = modeTransition(() => resized);

  transition.onBeforeEnter(pane);
  const revealed = new Promise<void>((resolve) => transition.onEnter(pane, resolve));
  await Promise.resolve();
  expect(veil.style.opacity).toBe("1");

  viewportReady();
  await revealed;
  expect(veil.style.opacity).toBe("0");
});

it("mostra a Activity, expande no clique, aciona a Action e dispensa", async () => {
  const channel = new InMemoryActivityChannel();
  const controller = new IslandController({
    feed: channel,
    surface: new InMemoryIslandSurface(),
    displays: new InMemoryDisplayGateway(),
    layouts: new InMemoryLayoutProvider(),
    scheduler: new ManualScheduler(),
    sizes: {
      idle: { width: 100, height: 10 },
      compact: { width: 300, height: 40 },
    },
    expandedSize: new InMemoryExpandedSize(),
    timings: {
      hoverDelayMs: 150,
      leaveDelayMs: 300,
      reshapeLeaveDelayMs: 900,
      shrinkFallbackMs: 500,
    },
  });
  const invoked: string[] = [];
  channel.onActionInvoked(sourceId("test"), (_id, action) => invoked.push(action));

  const { container } = render(() => (
    <IslandView
      controller={controller}
      now={0}
      tabContent={(props) => <ActivitySlot model={props.model} controller={controller} />}
    />
  ));
  await controller.start();

  channel.start(
    anActivity("Uma faixa", {
      actions: [{ id: actionId("pause"), label: "Pausar", icon: "pause" }],
    }),
  );
  await controller.settled();
  expect(screen.getByText("Uma faixa")).toBeDefined();

  fireEvent.click(container.querySelector(".island")!);
  await controller.settled();
  fireEvent.click(screen.getByRole("button", { name: "Pausar" }));
  expect(invoked).toEqual(["pause"]);

  fireEvent.click(screen.getByRole("button", { name: "Dispensar" }));
  await controller.settled();
  expect(screen.queryByText("Uma faixa")).toBeNull();
  expect(screen.getByText("Nada acontecendo")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Personalizar" }));
  fireEvent.keyDown(window, { key: "Escape" });
  await controller.settled();
  expect(screen.getByRole("tab", { name: "Home" }).getAttribute("aria-selected")).toBe("true");

  channel.start(anActivity("Principal", { priority: 20 }));
  channel.start(anActivity("Outra"));
  await controller.settled();
  fireEvent.click(screen.getByRole("button", { name: "Próxima Activity" }));
  await controller.settled();
  expect(screen.getByText("2/2")).toBeDefined();
});
