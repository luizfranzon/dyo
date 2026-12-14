import { formatTimeOfDay } from "@shared/time/format-time";

import "./clock.css";

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const zone = new Intl.DateTimeFormat("pt-BR", { timeZoneName: "longGeneric" });

const compact = (text: string) => text.replaceAll(".", "").replace(" de ", " ").toUpperCase();

const zoneName = (now: number): string =>
  (zone.formatToParts(now).find((part) => part.type === "timeZoneName")?.value ?? "").replace(
    " Padrão",
    "",
  );

const shortZone = (name: string): string => {
  const place = name.replace(/^Horário (de |do |da )?/i, "");

  return place.charAt(0).toUpperCase() + place.slice(1);
};

export const ClockWidget = (props: { now: number }) => (
  <div class="clock-widget" data-tone="violet">
    <div class="clock-date">
      <span class="clock-weekday">{compact(weekday.format(props.now))}</span>
      <span class="clock-day">{compact(dayMonth.format(props.now))}</span>
    </div>
    <strong class="clock-time">{formatTimeOfDay(props.now)}</strong>
    <span class="clock-zone long">{zoneName(props.now)}</span>
    <span class="clock-zone short">{shortZone(zoneName(props.now))}</span>
  </div>
);
