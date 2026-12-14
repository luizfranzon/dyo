import type { Unsubscribe } from "@shared/activity/activity-publisher";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import type { DesktopGateway, DesktopSnapshot } from "../application/desktop-gateway";

export class TauriDesktopGateway implements DesktopGateway {
  subscribe(listener: (snapshot: DesktopSnapshot) => void): Unsubscribe {
    let stopped = false;
    let receivedUpdate = false;
    const registration = listen<DesktopSnapshot>("desktop://snapshot", ({ payload }) => {
      receivedUpdate = true;
      if (!stopped) listener(payload);
    });

    void registration
      .then(() => invoke<DesktopSnapshot>("desktop_snapshot"))
      .then((snapshot) => {
        if (!stopped && !receivedUpdate) listener(snapshot);
      })
      .catch((error: unknown) => {
        if (stopped || receivedUpdate) return;
        console.error("Falha ao consultar as janelas do desktop", error);
        listener({ windows: [], exclusiveMonitor: null, pointer: null, pointerRestricted: false });
      });

    return () => {
      stopped = true;
      void registration.then(
        (unlisten) => unlisten(),
        () => undefined,
      );
    };
  }
}
