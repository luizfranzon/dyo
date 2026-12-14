import { formatTimeOfDay } from "@shared/time/format-time";
import { reducedMotion as reduced } from "@shared/ui/motion";
import { animate } from "motion";
import { For, from, Show } from "solid-js";
import { TransitionGroup } from "solid-transition-group";

import type { Notification, NotificationCenter } from "../application/notification-center";

import "./notifications.css";

export const NotificationList = (props: { center: NotificationCenter }) => {
  const notifications = from<readonly Notification[]>((set) =>
    props.center.subscribe((next) => set(() => next)),
  );

  return (
    <div class="notifications">
      <Show
        when={notifications()?.length}
        fallback={
          <div class="notifications-empty" data-piece>
            <span class="icon" data-icon="notifications" />
            <strong>Nenhuma notificação</strong>
            <span>Os avisos do Dyo aparecem aqui.</span>
          </div>
        }
      >
        <ul>
          <TransitionGroup
            onEnter={(element, done) => {
              if (reduced()) return done();
              void animate(element, { opacity: [0, 1], y: [-8, 0] }, { duration: 0.25 }).then(done);
            }}
            onExit={(element, done) => {
              if (reduced()) return done();
              const { offsetHeight } = element as HTMLElement;
              void animate(element, { opacity: 0, x: 24 }, { duration: 0.16 })
                .then(() =>
                  animate(
                    element,
                    { height: [`${offsetHeight}px`, "0px"], marginTop: [null, "-8px"] },
                    { duration: 0.18, ease: [0.4, 0, 0.2, 1] },
                  ),
                )
                .then(done);
            }}
          >
            <For each={notifications()}>
              {(notification) => (
                <li class="notification" data-piece data-tone={notification.tone}>
                  <span class="icon" data-icon={notification.icon ?? "notifications"} />
                  <div class="notification-text">
                    <strong>{notification.title}</strong>
                    <Show when={notification.body}>{(body) => <span>{body()}</span>}</Show>
                  </div>
                  <span class="notification-corner">
                    <time>{formatTimeOfDay(notification.at)}</time>
                    <button
                      type="button"
                      aria-label={`Dispensar ${notification.title}`}
                      title="Dispensar"
                      onClick={() => props.center.dismiss(notification.id)}
                    >
                      <span class="icon" data-icon="close" />
                    </button>
                  </span>
                </li>
              )}
            </For>
          </TransitionGroup>
        </ul>
      </Show>
    </div>
  );
};
