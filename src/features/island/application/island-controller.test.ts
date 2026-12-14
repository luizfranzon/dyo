import { InMemoryActivityChannel } from "@shared/activity/in-memory-activity-channel";
import {
  actionId,
  activityId,
  anActivity,
  sourceId,
} from "@shared/activity/testing/activity-fixtures";
import { ManualScheduler } from "@shared/time/testing/manual-scheduler";
import { beforeEach, describe, expect, it } from "vitest";

import { aDisplay } from "../domain/testing/displays";
import type { DesktopSnapshot } from "./desktop-gateway";
import { type BarSizes, IslandController, type IslandViewModel } from "./island-controller";
import {
  InMemoryDisplayGateway,
  InMemoryExpandedSize,
  InMemoryIslandSurface,
  InMemoryLayoutProvider,
} from "./testing/in-memory-ports";

const sizes: BarSizes = {
  idle: { width: 100, height: 10 },
  compact: { width: 300, height: 40 },
};
const expanded = { width: 400, height: 150 };

let channel: InMemoryActivityChannel;
let surface: InMemoryIslandSurface;
let displays: InMemoryDisplayGateway;
let layouts: InMemoryLayoutProvider;
let expandedSize: InMemoryExpandedSize;
let scheduler: ManualScheduler;
let controller: IslandController;
let view: IslandViewModel;
let desktopChanged: (snapshot: DesktopSnapshot) => void;
let reducedMotion: boolean;

const desktop: DesktopSnapshot = {
  windows: [],
  exclusiveMonitor: null,
  pointer: { x: 960, y: 5 },
  pointerRestricted: false,
};
const game = {
  bounds: aDisplay("main").bounds,
  monitor: { x: 0, y: 0 },
  captioned: false,
  maximized: false,
};

beforeEach(async () => {
  channel = new InMemoryActivityChannel();
  surface = new InMemoryIslandSurface();
  displays = new InMemoryDisplayGateway();
  layouts = new InMemoryLayoutProvider();
  scheduler = new ManualScheduler();
  expandedSize = new InMemoryExpandedSize(expanded);
  reducedMotion = false;
  controller = new IslandController({
    feed: channel,
    surface,
    displays,
    desktop: {
      subscribe(listener) {
        desktopChanged = listener;
        listener(desktop);
        return () => {};
      },
    },
    reducedMotion: () => reducedMotion,
    layouts,
    scheduler,
    sizes,
    expandedSize,
    timings: {
      hoverDelayMs: 150,
      leaveDelayMs: 300,
      reshapeLeaveDelayMs: 900,
      shrinkFallbackMs: 500,
    },
  });
  controller.subscribe((next) => {
    view = next;
  });
  await controller.start();
});

const advance = async (ms: number) => {
  scheduler.advanceBy(ms);
  await controller.settled();
};

const publish = async (activity = anActivity("a")) => {
  channel.start(activity);
  await controller.settled();
};

const expand = async () => {
  controller.clicked();
  await controller.settled();
};

const request = (detail = "Posso continuar?") =>
  anActivity("ask", {
    content: {
      title: "Claude",
      report: {
        origin: "Claude",
        context: "dyo",
        state: "waiting",
        title: "Pergunta",
        detail,
        elapsed: "Agora",
        attention: true,
      },
    },
  });

const maximized = { ...game, captioned: true, maximized: true };

const showDesktop = async (windows: DesktopSnapshot["windows"]) => {
  // The pointer rests away from the Island, so showing it again does not wait for it to leave.
  desktopChanged({ ...desktop, windows, pointer: { x: 960, y: 500 } });
  await controller.settled();
};

describe("pedido de um agente", () => {
  it("fica em Compact e não expande com o ponteiro", async () => {
    await publish(request());
    controller.pointerEntered();
    await advance(200);

    expect(view).toMatchObject({ mode: "compact", attention: true });

    await expand();
    expect(view).toMatchObject({ mode: "expanded", attention: false });
  });

  it("aparece por 5 s sobre um app maximizado, uma vez por pedido", async () => {
    await showDesktop([maximized]);
    expect(view.concealed).toBe(true);

    await publish(request());
    expect(view).toMatchObject({ concealed: false, attention: true });

    await advance(5000);
    expect(view.concealed).toBe(true);

    channel.update(request());
    await controller.settled();
    expect(view.concealed).toBe(true);

    channel.update(request("E agora?"));
    await controller.settled();
    expect(view.concealed).toBe(false);
  });

  it("espera o ponteiro sair antes de se esconder de novo", async () => {
    await showDesktop([maximized]);
    await publish(request());
    controller.pointerEntered();
    await advance(5000);

    expect(view.concealed).toBe(false);

    controller.pointerLeft();
    await advance(1000);
    expect(view.concealed).toBe(true);
  });

  it("nunca aparece sobre tela cheia, mesmo com um app maximizado atrás", async () => {
    await showDesktop([maximized, game]);
    await publish(request());

    expect(view.concealed).toBe(true);
  });

  it("não repete sobre o app maximizado o que já foi visto na área de trabalho", async () => {
    await publish(request());
    await showDesktop([maximized]);

    expect(view.concealed).toBe(true);
  });
});

describe("IslandController", () => {
  it("cancela o hover pendente e deixa o jogo receber o ponteiro enquanto a Island sai", async () => {
    controller.pointerEntered();
    await advance(100);
    desktopChanged({ ...desktop, windows: [game], pointerRestricted: true });
    await advance(60);

    expect(view).toMatchObject({ mode: "idle", concealed: true });
    expect(surface.visible).toBe(true);
    expect(surface.ignoringPointer).toBe(true);
    controller.clicked();
    controller.pointerEntered();
    controller.hideAnimationEnded();
    await advance(150);

    expect(view.mode).toBe("idle");
    expect(surface.visible).toBe(false);
  });

  it("considera só as janelas do Display da Island e preserva a edição", async () => {
    const otherMonitor = {
      ...game,
      monitor: { x: -1920, y: 0 },
      bounds: { ...game.bounds, x: -1920 },
    };
    const normal = { ...game, captioned: true, bounds: { x: 40, y: 80, width: 1100, height: 750 } };
    desktopChanged({ ...desktop, windows: [otherMonitor, normal] });
    await controller.settled();
    expect(view.concealed).toBe(false);

    await expand();
    controller.startCustomizing();
    await controller.settled();
    desktopChanged({ ...desktop, windows: [otherMonitor, game] });
    await controller.settled();
    await advance(300);
    expect(surface.visible).toBe(false);

    desktopChanged({ ...desktop, windows: [otherMonitor, normal] });
    await controller.settled();
    expect(view).toMatchObject({ mode: "expanded", customizing: true, concealed: false });
    expect(surface.visible).toBe(true);
    expect(surface.ignoringPointer).toBe(false);
  });

  it.each([
    ["maximizada", { ...game, captioned: true, maximized: true }],
    ["em tela cheia sem bordas", game],
  ])("fica oculta com uma janela %s atrás de uma janela normal", async (_, covering) => {
    const normal = { ...game, captioned: true, bounds: { x: 40, y: 80, width: 1100, height: 750 } };
    desktopChanged({ ...desktop, windows: [normal, covering] });
    await controller.settled();

    expect(view.concealed).toBe(true);
  });

  it("oculta a Island do monitor da janela maximizada e a restaura ao voltar ao tamanho normal", async () => {
    const browser = {
      ...game,
      bounds: aDisplay("main").workArea,
      captioned: true,
      maximized: true,
    };
    const otherMonitor = {
      ...browser,
      monitor: { x: -1920, y: 0 },
      bounds: { ...browser.bounds, x: -1920 },
    };
    desktopChanged({ ...desktop, windows: [otherMonitor] });
    await controller.settled();
    expect(view.concealed).toBe(false);

    desktopChanged({ ...desktop, windows: [otherMonitor, browser] });
    await controller.settled();
    expect(view.concealed).toBe(true);
    expect(surface.ignoringPointer).toBe(true);
    controller.hideAnimationEnded();
    await controller.settled();
    expect(surface.visible).toBe(false);

    const restored = {
      ...browser,
      maximized: false,
      bounds: { x: 40, y: 80, width: 1100, height: 750 },
    };
    desktopChanged({ ...desktop, windows: [otherMonitor, restored] });
    await controller.settled();
    expect(view.concealed).toBe(false);
    expect(surface.visible).toBe(true);
    expect(surface.ignoringPointer).toBe(false);
  });

  it("volta em Compact sem armar o hover sob um ponteiro parado, mesmo antes do fim da saída", async () => {
    await publish();
    await expand();
    desktopChanged({ ...desktop, exclusiveMonitor: game.monitor });
    await controller.settled();
    expect(view.concealed).toBe(true);

    desktopChanged(desktop);
    await controller.settled();
    controller.pointerEntered();
    await advance(300);
    expect(view).toMatchObject({ mode: "compact", concealed: false });
    expect(surface.visible).toBe(true);

    desktopChanged({ ...desktop, pointer: { x: 600, y: 300 } });
    controller.pointerEntered();
    await advance(150);
    expect(view.mode).toBe("expanded");
  });

  it("bloqueia hover durante captura em modo janela até o ponteiro sair da Island", async () => {
    desktopChanged({ ...desktop, pointerRestricted: true });
    controller.pointerEntered();
    await advance(200);
    expect(view).toMatchObject({ mode: "idle", concealed: false });

    desktopChanged(desktop);
    controller.pointerEntered();
    await advance(200);
    expect(view.mode).toBe("idle");

    desktopChanged({ ...desktop, pointer: { x: 600, y: 300 } });
    controller.pointerEntered();
    await advance(150);
    expect(view.mode).toBe("expanded");
  });

  it("oculta a janela imediatamente com movimento reduzido", async () => {
    reducedMotion = true;
    desktopChanged({ ...desktop, windows: [game] });
    await controller.settled();

    expect(surface.visible).toBe(false);
    expect(view.concealed).toBe(true);
  });

  it("começa em Idle, posiciona a janela e só então a mostra", () => {
    expect(view).toMatchObject({ mode: "idle", primary: null, featured: null });
    expect(surface.bounds).toEqual({ x: 910, y: 0, width: 100, height: 10 });
    expect(surface.visible).toBe(true);
  });

  it("mostra a Primary Activity em Compact", async () => {
    await publish();

    expect(view).toMatchObject({ mode: "compact", size: sizes.compact });
    expect(surface.bounds).toMatchObject(sizes.compact);
  });

  it("expande depois do hover, com a janela crescendo antes de a UI mudar", async () => {
    await publish();
    let boundsWhenViewChanged: unknown;
    controller.subscribe((next) => {
      if (next.mode === "expanded") boundsWhenViewChanged = surface.bounds;
    });

    controller.pointerEntered();
    await advance(149);
    expect(view.mode).toBe("compact");
    await advance(1);

    expect(view.mode).toBe("expanded");
    expect(boundsWhenViewChanged).toMatchObject(expanded);
  });

  it("não expande se o mouse sair antes", async () => {
    await publish();
    controller.pointerEntered();
    controller.pointerLeft();
    await advance(1000);

    expect(view.mode).toBe("compact");
  });

  it("ao recolher, encolhe a janela só no fim da transição", async () => {
    await publish();
    await expand();
    controller.pointerLeft();
    await advance(300);

    expect(view.mode).toBe("compact");
    expect(surface.bounds).toMatchObject(expanded);

    const viewport = await controller.transitionEnded();

    expect(surface.bounds).toMatchObject(sizes.compact);
    expect(viewport).toEqual(sizes.compact);
  });

  it("mantém a área do WebView na mesma posição ao mudar de modo", async () => {
    await publish();
    await expand();
    controller.pointerLeft();
    await advance(300);
    await controller.transitionEnded();

    expect(surface.history.map(({ width }) => width)).toEqual([100, 300, 400, 300]);
    expect(surface.viewports).toEqual(
      surface.history.map(() => ({ x: 640, y: 0, width: 640, height: 210 })),
    );
  });

  it("encolhe mesmo sem o aviso de fim de transição", async () => {
    await publish();
    channel.end(activityId("a"));
    await controller.settled();
    await advance(500);

    expect(surface.bounds).toMatchObject(sizes.idle);
  });

  it("descarta o encolhimento pendente se voltar a crescer", async () => {
    await publish();
    await expand();
    controller.pointerLeft();
    await advance(300);
    await expand();
    await advance(1000);

    expect(surface.bounds).toMatchObject(expanded);
  });

  it("continua expandida se o mouse voltar antes do prazo", async () => {
    await publish();
    await expand();
    controller.pointerLeft();
    controller.pointerEntered();
    await advance(1000);

    expect(view.mode).toBe("expanded");
  });

  it("repassa Action e Dismiss ao feed", async () => {
    const invoked: string[] = [];
    channel.onActionInvoked(sourceId("test"), (id, action) => invoked.push(`${id}:${action}`));
    await publish(anActivity("a", { actions: [{ id: actionId("play"), label: "Tocar" }] }));

    controller.invokeAction(activityId("a"), actionId("play"));
    controller.dismiss(activityId("a"));
    await controller.settled();

    expect(invoked).toEqual(["a:play"]);
    expect(view.mode).toBe("idle");
  });

  it("acompanha mudanças de Display e de Layout", async () => {
    displays.connect([aDisplay("main", { workArea: { x: 0, y: 40, width: 1000, height: 800 } })]);
    await controller.settled();
    expect(surface.bounds).toMatchObject({ x: 450, y: 40 });

    layouts.change([{ display: "primary", edge: "left", alignment: "start" }]);
    await controller.settled();
    controller.transitionEnded();
    await controller.settled();
    expect(surface.bounds).toEqual({ x: 0, y: 40, width: 10, height: 100 });
    expect(view).toMatchObject({ edge: "left", size: { width: 10, height: 100 } });
  });

  it("reserva na janela a curva de cada estado e a sombra", async () => {
    const framed = new IslandController({
      feed: channel,
      surface,
      displays,
      layouts,
      scheduler,
      sizes,
      expandedSize,
      timings: { hoverDelayMs: 1, leaveDelayMs: 1, reshapeLeaveDelayMs: 1, shrinkFallbackMs: 1 },
      frame: { flare: { idle: 12, compact: 16, expanded: 22 }, shadow: 20 },
    });
    let framedView: IslandViewModel | undefined;
    framed.subscribe((next) => {
      framedView = next;
    });
    await framed.start();

    expect(surface.bounds).toMatchObject({ width: 124, height: 30 });
    expect(framedView).toMatchObject({ size: sizes.idle, flare: 12 });

    framed.clicked();
    await framed.settled();
    expect(surface.bounds).toMatchObject({ width: 444, height: 170 });
    expect(framedView?.flare).toBe(22);

    layouts.change([{ display: "primary", edge: "left", alignment: "start" }]);
    await framed.settled();
    framed.transitionEnded();
    await framed.settled();
    expect(surface.bounds).toMatchObject({ width: 420, height: 194 });
    framed.dispose();
  });

  it("sem moldura, a curva é zero", () => {
    expect(view.flare).toBe(0);
  });

  it("esconde a janela sem Displays e a mostra quando voltarem", async () => {
    displays.connect([]);
    await controller.settled();
    expect(surface.visible).toBe(false);

    displays.connect([aDisplay("main")]);
    await controller.settled();
    expect(surface.visible).toBe(true);
  });

  it("expande sem Activity e acompanha o tamanho do conteúdo", async () => {
    await expand();
    expect(view).toMatchObject({ mode: "expanded", activityCount: 0, size: expanded });

    expandedSize.resize({ width: 500, height: 150 });
    await controller.settled();
    expect(surface.bounds).toMatchObject({ width: 500 });
  });

  it("passa por um tamanho que contém os dois quando um lado cresce e o outro encolhe", async () => {
    await expand();
    controller.startCustomizing();
    await controller.settled();
    expandedSize.resize({ width: 700, height: 150 });
    controller.endCustomizing();
    await controller.settled();

    expect(surface.bounds).toMatchObject({ width: 700, height: 210 });

    controller.transitionEnded();
    await controller.settled();
    expect(surface.bounds).toMatchObject({ width: 700, height: 150 });
  });

  it("atualizações durante a animação não adiam o encolhimento", async () => {
    await publish();
    await expand();
    controller.pointerLeft();
    await advance(300);
    await advance(400);
    channel.update(anActivity("a", { content: { title: "novo" } }));
    await controller.settled();
    await advance(100);

    expect(surface.bounds).toMatchObject(sizes.compact);
  });

  it("troca de aba, customiza e passa pelo carrossel", async () => {
    await publish(anActivity("a"));
    await publish(anActivity("b"));
    await expand();
    controller.stepFeatured(1);
    await controller.settled();
    expect(view).toMatchObject({ activityCount: 2, featuredIndex: 0 });

    controller.selectTab("widgets");
    controller.startCustomizing();
    await controller.settled();
    expect(view).toMatchObject({ tab: "widgets", customizing: true });
    expect(view.secondary?.id).toBe(activityId("a"));
  });

  it("não redimensiona a janela ao trocar de aba", async () => {
    await expand();
    const moves = surface.history.length;

    controller.selectTab("notifications");
    await controller.settled();

    expect(view.size.width).toBe(380);
    expect(surface.history).toHaveLength(moves);
    expect(surface.bounds).toMatchObject(expanded);
  });

  it("dá mais prazo para o mouse voltar depois de trocar de aba", async () => {
    await expand();
    controller.selectTab("notifications");
    controller.pointerLeft();
    await advance(899);
    expect(view.mode).toBe("expanded");

    await advance(1);
    expect(view.mode).toBe("idle");
  });

  it("para de reagir depois do dispose", async () => {
    controller.dispose();
    await publish();

    expect(view.mode).toBe("idle");
  });
});
