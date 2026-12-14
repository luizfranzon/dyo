import type { ActionId, Activity, ActivityId } from "@shared/activity/activity";
import type { ActivityFeed } from "@shared/activity/activity-feed";
import type { Unsubscribe } from "@shared/activity/activity-publisher";
import type { Cancel, Scheduler } from "@shared/time/scheduler";
import { traceHover } from "@shared/ui/hover-trace";

import type { Display, Rect, Size } from "../domain/display";
import type { Alignment, Edge } from "../domain/edge";
import { coveringSize, islandBounds, orientedSize } from "../domain/geometry";
import {
  asksAttention,
  INITIAL_STATE,
  ISLAND_TABS,
  type IslandEffect,
  type IslandEvent,
  type IslandMode,
  type IslandState,
  type IslandTab,
  transition,
} from "../domain/island-state";
import { resolveLayout } from "../domain/layout";
import { DEFAULT_PLACEMENT } from "../domain/placement";
import { type ActivitySelectionPolicy, byPriorityThenRecency } from "../domain/selection-policy";
import type { DesktopGateway, DesktopSnapshot } from "./desktop-gateway";
import type { DisplayGateway } from "./display-gateway";
import type { ExpandedSizeProvider } from "./expanded-size";
import type { IslandSurface } from "./island-surface";
import type { LayoutProvider } from "./layout-provider";

export interface IslandViewModel {
  readonly mode: IslandMode;
  readonly primary: Activity | null;
  readonly secondary: Activity | null;
  readonly featured: Activity | null;
  readonly featuredIndex: number;
  readonly activityCount: number;
  readonly tab: IslandTab;
  readonly customizing: boolean;
  readonly edge: Edge;
  readonly alignment: Alignment;
  readonly size: Size;
  readonly flare: number;
  readonly concealed: boolean;
  readonly attention: boolean;
}

export const SCREEN_SLIDE_MS = 200;
const SLIDE_FALLBACK_MS = SCREEN_SLIDE_MS + 50;
const ATTENTION_PEEK_MS = 5000;
const PEEK_RETRY_MS = 1000;

export interface IslandFrame {
  readonly flare: Readonly<Record<IslandMode, number>>;
  readonly shadow: number;
}

const NO_FRAME: IslandFrame = { flare: { idle: 0, compact: 0, expanded: 0 }, shadow: 0 };

export interface BarSizes {
  readonly idle: Size;
  readonly compact: Size;
  /** The larger Compact of an Activity that needs the person. */
  readonly attention?: Size;
}

export interface IslandTimings {
  readonly hoverDelayMs: number;
  readonly leaveDelayMs: number;
  readonly reshapeLeaveDelayMs: number;
  readonly shrinkFallbackMs: number;
  readonly attentionPeekMs?: number;
}

export interface IslandControllerDeps {
  readonly feed: ActivityFeed;
  readonly surface: IslandSurface;
  readonly displays: DisplayGateway;
  readonly desktop?: DesktopGateway;
  readonly reducedMotion?: () => boolean;
  readonly layouts: LayoutProvider;
  readonly scheduler: Scheduler;
  readonly sizes: BarSizes;
  readonly expandedSize: ExpandedSizeProvider;
  readonly timings: IslandTimings;
  readonly frame?: IslandFrame;
  readonly policy?: ActivitySelectionPolicy;
}

const sameRect = (a: Rect | null, b: Rect): boolean =>
  a !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

const covers = (outer: Rect, inner: Rect): boolean =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.width >= inner.x + inner.width &&
  outer.y + outer.height >= inner.y + inner.height;

export class IslandController {
  private state: IslandState = INITIAL_STATE;
  private view: IslandViewModel;
  private windowSize: Size | null = null;
  private windowBounds: Rect | null = null;
  private hoverBounds: Rect | null = null;
  private viewportBounds: Rect | null = null;
  private clipped = false;
  private visible = false;
  private display: Display | null = null;
  private desktop: DesktopSnapshot | null = null;
  private hideForApp = false;
  private concealed = false;
  /** The request being shown over a maximized app, and whether its time is running. */
  private peeked: string | null = null;
  private peeking = false;
  private cancelPeek: Cancel | null = null;
  private ignoringPointer = false;
  private hoverNeedsExit = false;
  private cancelConceal: Cancel | null = null;
  private work: Promise<void> = Promise.resolve();
  private cancelHover: Cancel | null = null;
  private cancelLeave: Cancel | null = null;
  private pendingShrink: { size: Size; bounds: Rect; viewport: Rect; cancel: Cancel } | null = null;
  private readonly listeners = new Set<(view: IslandViewModel) => void>();
  private readonly subscriptions: Unsubscribe[] = [];

  constructor(private readonly deps: IslandControllerDeps) {
    this.view = this.buildView(DEFAULT_PLACEMENT.edge, DEFAULT_PLACEMENT.alignment);
  }

  start(): Promise<void> {
    const { feed, displays, layouts, expandedSize } = this.deps;

    this.subscriptions.push(
      feed.subscribe((activities) => this.dispatch({ type: "activitiesChanged", activities })),
      displays.onDisplaysChanged(() => this.render()),
      layouts.onLayoutChanged(() => this.render()),
      expandedSize.onSizeChanged(() => this.render()),
    );
    if (this.deps.desktop) {
      this.subscriptions.push(
        this.deps.desktop.subscribe((desktop) => this.desktopChanged(desktop)),
      );
    }
    this.render();

    return this.settled();
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions.splice(0)) unsubscribe();
    this.cancelHover?.();
    this.cancelLeave?.();
    this.cancelConceal?.();
    this.cancelPeek?.();
    this.pendingShrink?.cancel();
    this.listeners.clear();
  }

  subscribe(listener: (view: IslandViewModel) => void): Unsubscribe {
    this.listeners.add(listener);
    listener(this.view);

    return () => {
      this.listeners.delete(listener);
    };
  }

  settled(): Promise<void> {
    return this.work;
  }

  usesStableViewport(): boolean {
    return this.clipped;
  }

  pointerEntered(): void {
    if (this.hoverBlocked()) return;
    this.dispatch({ type: "pointerEntered" });
  }

  pointerLeft(): void {
    if (this.hideForApp || this.concealed) return;
    this.dispatch({ type: "pointerLeft" });
  }

  clicked(): void {
    if (this.hideForApp || this.concealed) return;
    this.dispatch({ type: "clicked" });
  }

  selectTab(tab: IslandTab): void {
    this.dispatch({ type: "tabSelected", tab });
  }

  startCustomizing(): void {
    this.dispatch({ type: "customizeStarted" });
  }

  endCustomizing(): void {
    this.dispatch({ type: "customizeEnded" });
  }

  stepFeatured(delta: 1 | -1): void {
    this.dispatch({ type: "featuredStepped", delta });
  }

  invokeAction(id: ActivityId, action: ActionId): void {
    this.deps.feed.invokeAction(id, action);
  }

  dismiss(id: ActivityId): void {
    this.deps.feed.dismiss(id);
  }

  transitionEnded(source: "animation" | "fallback" = "animation"): Promise<Size | null> {
    const pending = this.pendingShrink;
    traceHover("resize:settled", { source, pendingShrink: Boolean(pending) });
    if (!pending) return Promise.resolve(null);

    pending.cancel();
    this.pendingShrink = null;
    this.enqueue(() => this.moveWindow(pending.size, pending.bounds, pending.viewport));

    return this.settled().then(() =>
      this.clipped ? null : { width: pending.bounds.width, height: pending.bounds.height },
    );
  }

  private dispatch(event: IslandEvent): void {
    const previous = this.state;
    const { state, effects } = transition(
      previous,
      event,
      this.deps.policy ?? byPriorityThenRecency,
    );

    this.state = state;
    if (event.type !== "activitiesChanged" || previous.mode !== state.mode) {
      traceHover(event.type, { from: previous.mode, to: state.mode, effects });
    }
    for (const effect of effects) this.apply(effect);

    if (state !== previous) this.render();
  }

  private apply(effect: IslandEffect): void {
    const { scheduler, timings } = this.deps;

    switch (effect) {
      case "startHover":
        this.cancelHover?.();
        this.cancelHover = scheduler.schedule(timings.hoverDelayMs, () => {
          if (!this.hoverBlocked()) this.dispatch({ type: "hoverElapsed" });
        });
        break;
      case "startLeave":
        this.scheduleLeave(timings.leaveDelayMs);
        break;
      case "startSlowLeave":
        this.scheduleLeave(timings.reshapeLeaveDelayMs);
        break;
      case "cancelHover":
        this.cancelHover?.();
        break;
      case "cancelLeave":
        this.cancelLeave?.();
        break;
    }
  }

  private scheduleLeave(delayMs: number): void {
    this.cancelLeave?.();
    this.cancelLeave = this.deps.scheduler.schedule(delayMs, () =>
      this.dispatch({ type: "leaveElapsed" }),
    );
  }

  private enqueue(task: () => Promise<void>): void {
    this.work = this.work
      .then(task)
      .catch((error: unknown) => console.error("Falha ao atualizar a janela da Island", error));
  }

  private render(): void {
    this.enqueue(() => this.sync());
  }

  private hoverBlocked(): boolean {
    return (
      this.hideForApp ||
      this.concealed ||
      this.hoverNeedsExit ||
      Boolean(this.desktop?.pointerRestricted)
    );
  }

  private desktopChanged(desktop: DesktopSnapshot): void {
    const first = this.desktop === null;
    this.desktop = desktop;
    const changed = this.updateConcealment();
    if (desktop.pointerRestricted) {
      this.cancelHover?.();
      this.hoverNeedsExit = true;
    } else if (!this.hideForApp && !this.concealed) {
      this.rearmHover();
    }

    if (first || changed) this.render();
  }

  private rearmHover(): void {
    const pointer = this.desktop?.pointer;
    const bounds = this.hoverBounds;
    if (!pointer || !bounds || !covers(bounds, { ...pointer, width: 1, height: 1 })) {
      this.hoverNeedsExit = false;
    }
  }

  private updateConcealment(): boolean {
    const bounds = this.display?.bounds;
    const onDisplay = (monitor: DesktopSnapshot["exclusiveMonitor"]): boolean =>
      Boolean(bounds && monitor && monitor.x === bounds.x && monitor.y === bounds.y);
    const windows = this.desktop?.windows.filter((window) => onDisplay(window.monitor)) ?? [];
    const fullscreen =
      onDisplay(this.desktop?.exclusiveMonitor ?? null) ||
      Boolean(
        bounds && windows.some((window) => !window.captioned && covers(window.bounds, bounds)),
      );
    const maximized = windows.some((window) => window.maximized);
    const peeking = this.updatePeek(maximized && !fullscreen);
    const hideForApp = fullscreen || (maximized && !peeking);
    if (hideForApp === this.hideForApp) return false;

    this.hideForApp = hideForApp;
    if (hideForApp) {
      this.hoverNeedsExit = true;
      this.cancelHover?.();
      this.cancelLeave?.();
    }
    return true;
  }

  /** A request shows over a maximized app once, for a few seconds. */
  private updatePeek(overMaximized: boolean): boolean {
    const { primary } = this.state;
    const report = primary?.content.report;
    const request = report?.attention ? `${primary!.id}:${report.detail}` : null;

    if (!request || !overMaximized) {
      this.cancelPeek?.();
      this.peeking = false;
      // Seen on the desktop counts as seen: a later maximize must not repeat it.
      this.peeked = request;

      return false;
    }
    if (this.peeked !== request) {
      this.peeked = request;
      this.peeking = true;
      this.schedulePeekEnd(this.deps.timings.attentionPeekMs ?? ATTENTION_PEEK_MS);
    }

    return this.peeking;
  }

  private schedulePeekEnd(delayMs: number): void {
    this.cancelPeek?.();
    this.cancelPeek = this.deps.scheduler.schedule(delayMs, () => {
      if (this.state.pointerInside || this.state.mode === "expanded") {
        this.schedulePeekEnd(PEEK_RETRY_MS);

        return;
      }
      this.peeking = false;
      if (this.updateConcealment()) this.render();
    });
  }

  hideAnimationEnded(): void {
    this.enqueue(async () => {
      if (!this.hideForApp || !this.concealed || !this.visible) return;
      await this.deps.surface.hide();
      this.visible = false;
      this.cancelConceal?.();
      this.cancelConceal = null;
    });
  }

  private async conceal(edge: Edge, alignment: Alignment): Promise<void> {
    if (this.concealed) return;
    this.concealed = true;
    this.pendingShrink?.cancel();
    this.pendingShrink = null;
    try {
      await this.deps.surface.setIgnorePointer(true);
      this.ignoringPointer = true;
    } catch (error) {
      console.error("Falha ao liberar o ponteiro durante a saída da Island", error);
    }
    this.publish(this.buildView(edge, alignment));
    if (!this.visible) return;

    if (!this.ignoringPointer || this.deps.reducedMotion?.()) {
      await this.deps.surface.hide();
      this.visible = false;
    } else {
      this.cancelConceal = this.deps.scheduler.schedule(SLIDE_FALLBACK_MS, () =>
        this.hideAnimationEnded(),
      );
    }
  }

  private targetSize(edge: Edge): Size {
    const { mode, tab, customizing } = this.state;
    if (mode === "expanded") return this.deps.expandedSize.sizeFor(tab, customizing);

    const { sizes } = this.deps;
    // The card holds text, so a side Edge does not turn it on its side.
    if (asksAttention(this.state)) return sizes.attention ?? orientedSize(sizes.compact, edge);

    return orientedSize(sizes[mode], edge);
  }

  private flare(): number {
    return (this.deps.frame ?? NO_FRAME).flare[this.state.mode];
  }

  private footprint(edge: Edge): Size {
    const { mode, customizing } = this.state;
    if (mode !== "expanded") return this.targetSize(edge);

    return ISLAND_TABS.map((tab) => this.deps.expandedSize.sizeFor(tab, customizing)).reduce(
      coveringSize,
    );
  }

  private framedSize({ width, height }: Size, edge: Edge, flare: number): Size {
    const along = 2 * flare;
    const across = (this.deps.frame ?? NO_FRAME).shadow;
    const vertical = edge === "left" || edge === "right";

    return vertical
      ? { width: width + across, height: height + along }
      : { width: width + along, height: height + across };
  }

  private viewportSize(edge: Edge): Size {
    const { sizes, expandedSize, frame = NO_FRAME } = this.deps;
    const bars = (["idle", "compact"] as const).map((mode) =>
      this.framedSize(orientedSize(sizes[mode], edge), edge, frame.flare[mode]),
    );
    const expanded = ISLAND_TABS.flatMap((tab) =>
      [false, true].map((customizing) =>
        this.framedSize(expandedSize.sizeFor(tab, customizing), edge, frame.flare.expanded),
      ),
    );

    const cards = sizes.attention
      ? [this.framedSize(sizes.attention, edge, frame.flare.compact)]
      : [];

    return [...bars, ...cards, ...expanded].reduce(coveringSize);
  }

  private async sync(): Promise<void> {
    const { surface, displays, layouts, scheduler, timings } = this.deps;
    if (this.deps.desktop && !this.desktop) return;
    const [active] = resolveLayout(layouts.getLayout(), await displays.getDisplays()).active;
    this.display = active?.display ?? null;
    this.updateConcealment();

    if (!active) {
      this.visible = false;
      this.windowSize = null;
      this.windowBounds = null;
      this.hoverBounds = null;
      this.viewportBounds = null;
      this.pendingShrink?.cancel();
      this.pendingShrink = null;
      this.cancelConceal?.();
      this.cancelConceal = null;
      await surface.hide();

      return;
    }

    const { placement, display } = active;
    if (this.hideForApp) {
      await this.conceal(placement.edge, placement.alignment);
      return;
    }

    if (this.concealed) {
      this.cancelConceal?.();
      this.cancelConceal = null;
      this.state = transition(
        this.state,
        { type: "visibilityRestored" },
        this.deps.policy ?? byPriorityThenRecency,
      ).state;
    }

    const size = this.framedSize(this.footprint(placement.edge), placement.edge, this.flare());
    const covering = this.windowSize ? coveringSize(this.windowSize, size) : size;
    const bounds = islandBounds(size, placement, display);
    const coveringBounds = islandBounds(covering, placement, display);
    const viewport = islandBounds(
      coveringSize(covering, this.viewportSize(placement.edge)),
      placement,
      display,
    );
    const pending = this.pendingShrink;
    this.hoverBounds = islandBounds(this.targetSize(placement.edge), placement, display);

    if (!sameRect(coveringBounds, bounds)) {
      await this.moveWindow(covering, coveringBounds, viewport);

      if (!pending || !sameRect(pending.bounds, bounds) || !sameRect(pending.viewport, viewport)) {
        pending?.cancel();
        this.pendingShrink = {
          size,
          bounds,
          viewport,
          cancel: scheduler.schedule(timings.shrinkFallbackMs, () => {
            void this.transitionEnded("fallback");
          }),
        };
        traceHover("window:shrink-scheduled", { delayMs: timings.shrinkFallbackMs });
      }
    } else {
      pending?.cancel();
      this.pendingShrink = null;
      await this.moveWindow(size, bounds, viewport);
    }

    if (this.hideForApp) return;

    this.publish(this.buildView(placement.edge, placement.alignment));
    if (!this.visible) {
      await surface.show();
      this.visible = true;
    }

    if (this.concealed && !this.hideForApp) {
      if (this.ignoringPointer) {
        await surface.setIgnorePointer(false);
        this.ignoringPointer = false;
      }
      if (this.hideForApp) {
        this.hideAnimationEnded();
        return;
      }
      this.concealed = false;
      if (!this.desktop?.pointerRestricted) this.rearmHover();
      this.publish(this.buildView(placement.edge, placement.alignment));
    }
  }

  private async moveWindow(size: Size, bounds: Rect, viewport: Rect): Promise<void> {
    if (sameRect(this.windowBounds, bounds) && sameRect(this.viewportBounds, viewport)) return;

    traceHover("window:bounds-start", { ...bounds, viewport });
    this.clipped = (await this.deps.surface.setBounds(bounds, viewport)) === "clipped";
    this.windowSize = size;
    this.windowBounds = bounds;
    this.viewportBounds = viewport;
    traceHover("window:bounds-end", { ...bounds, viewport, clipped: this.clipped });
  }

  private buildView(edge: Edge, alignment: Alignment): IslandViewModel {
    const { mode, primary, secondary, featured, activities, tab, customizing } = this.state;

    return {
      mode,
      primary,
      secondary,
      featured,
      featuredIndex: activities.findIndex((activity) => activity.id === featured?.id),
      activityCount: activities.length,
      tab,
      customizing,
      edge,
      alignment,
      size: this.targetSize(edge),
      flare: this.flare(),
      concealed: this.concealed,
      attention: asksAttention(this.state),
    };
  }

  private publish(view: IslandViewModel): void {
    if (this.view.mode !== view.mode) {
      traceHover("view:mode", { from: this.view.mode, to: view.mode, ...view.size });
    }
    this.view = view;
    for (const listener of this.listeners) listener(view);
  }
}
