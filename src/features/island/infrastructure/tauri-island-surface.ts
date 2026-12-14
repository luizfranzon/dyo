import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

import type { IslandSurface } from "../application/island-surface";
import type { Rect } from "../domain/display";

export class TauriIslandSurface implements IslandSurface {
  private readonly window = getCurrentWindow();

  show(): Promise<void> {
    return this.window.show();
  }

  hide(): Promise<void> {
    return this.window.hide();
  }

  setIgnorePointer(ignore: boolean): Promise<void> {
    return this.window.setIgnoreCursorEvents(ignore);
  }

  async setBounds({ x, y, width, height }: Rect, viewport: Rect): Promise<"clipped" | void> {
    if (await invoke<boolean>("island_set_bounds", { x, y, width, height, viewport })) {
      return "clipped";
    }
  }
}
