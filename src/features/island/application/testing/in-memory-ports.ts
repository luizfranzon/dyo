import type { Display, Rect, Size } from "../../domain/display";
import type { IslandTab } from "../../domain/island-state";
import type { Layout } from "../../domain/layout";
import { DEFAULT_PLACEMENT } from "../../domain/placement";
import { aDisplay } from "../../domain/testing/displays";
import type { DisplayGateway } from "../display-gateway";
import type { ExpandedSizeProvider } from "../expanded-size";
import type { IslandSurface } from "../island-surface";
import type { LayoutProvider } from "../layout-provider";

class Listeners {
  private readonly listeners = new Set<() => void>();

  add(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(): void {
    for (const listener of this.listeners) listener();
  }
}

export class InMemoryIslandSurface implements IslandSurface {
  visible = false;
  ignoringPointer = false;
  readonly history: Rect[] = [];
  readonly viewports: Rect[] = [];

  get bounds(): Rect | undefined {
    return this.history.at(-1);
  }

  async show(): Promise<void> {
    this.visible = true;
  }

  async hide(): Promise<void> {
    this.visible = false;
  }

  async setIgnorePointer(ignore: boolean): Promise<void> {
    this.ignoringPointer = ignore;
  }

  async setBounds(rect: Rect, viewport: Rect): Promise<void> {
    this.history.push(rect);
    this.viewports.push(viewport);
  }
}

export class InMemoryDisplayGateway implements DisplayGateway {
  private readonly listeners = new Listeners();

  constructor(private displays: readonly Display[] = [aDisplay("main")]) {}

  async getDisplays(): Promise<readonly Display[]> {
    return this.displays;
  }

  onDisplaysChanged(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  connect(displays: readonly Display[]): void {
    this.displays = displays;
    this.listeners.emit();
  }
}

export class InMemoryLayoutProvider implements LayoutProvider {
  private readonly listeners = new Listeners();

  constructor(private layout: Layout = [DEFAULT_PLACEMENT]) {}

  getLayout(): Layout {
    return this.layout;
  }

  onLayoutChanged(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  change(layout: Layout): void {
    this.layout = layout;
    this.listeners.emit();
  }
}

export class InMemoryExpandedSize implements ExpandedSizeProvider {
  private readonly listeners = new Listeners();

  constructor(private size: Size = { width: 400, height: 150 }) {}

  sizeFor(tab: IslandTab, customizing: boolean): Size {
    if (tab === "notifications") return { width: 380, height: this.size.height };

    return customizing ? { width: 640, height: this.size.height + 60 } : this.size;
  }

  onSizeChanged(listener: () => void): () => void {
    return this.listeners.add(listener);
  }

  resize(size: Size): void {
    this.size = size;
    this.listeners.emit();
  }
}
