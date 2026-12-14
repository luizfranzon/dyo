import type { Unsubscribe } from "@shared/activity/activity-publisher";
import {
  availableMonitors,
  getCurrentWindow,
  type Monitor,
  primaryMonitor,
} from "@tauri-apps/api/window";

import type { DisplayGateway } from "../application/display-gateway";
import type { Display, DisplayId, Rect } from "../domain/display";

const toRect = (area: Monitor["workArea"]): Rect => ({
  x: area.position.x,
  y: area.position.y,
  width: area.size.width,
  height: area.size.height,
});

const toDisplay = (monitor: Monitor, primary: Monitor | null): Display => {
  const { x, y } = monitor.position;

  return {
    id: `${monitor.name ?? "display"}@${x},${y}` as DisplayId,
    isPrimary: primary?.position.x === x && primary.position.y === y,
    bounds: toRect(monitor),
    workArea: toRect(monitor.workArea),
    scaleFactor: monitor.scaleFactor,
  };
};

export class TauriDisplayGateway implements DisplayGateway {
  private known = "";

  async getDisplays(): Promise<readonly Display[]> {
    const [monitors, primary] = await Promise.all([availableMonitors(), primaryMonitor()]);
    const displays = monitors.map((monitor) => toDisplay(monitor, primary));
    this.known = JSON.stringify(displays);

    return displays;
  }

  onDisplaysChanged(listener: () => void): Unsubscribe {
    const window = getCurrentWindow();
    const check = async (): Promise<void> => {
      const before = this.known;
      await this.getDisplays();
      if (this.known !== before) listener();
    };
    const registrations = [window.onMoved(check), window.onScaleChanged(check)];

    return () => {
      for (const registration of registrations) void registration.then((unlisten) => unlisten());
    };
  }
}
