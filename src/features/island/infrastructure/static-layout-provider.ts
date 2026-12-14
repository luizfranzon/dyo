import type { Unsubscribe } from "@shared/activity/activity-publisher";

import type { LayoutProvider } from "../application/layout-provider";
import type { Layout } from "../domain/layout";

export class StaticLayoutProvider implements LayoutProvider {
  constructor(private readonly layout: Layout) {}

  getLayout(): Layout {
    return this.layout;
  }

  onLayoutChanged(): Unsubscribe {
    return () => {};
  }
}
