import { formatTimeOfDay } from "@shared/time/format-time";
import { FakeClock } from "@shared/time/testing/fake-clock";
import { describe, expect, it } from "vitest";

import { type Notification, NotificationCenter } from "./notification-center";

const watch = (center: NotificationCenter) => {
  const seen = { list: [] as readonly Notification[], changes: 0 };
  center.subscribe((next) => {
    seen.list = next;
    seen.changes++;
  });

  return seen;
};

describe("NotificationCenter", () => {
  it("guarda os avisos do mais novo para o mais antigo, até um limite", () => {
    const clock = new FakeClock();
    const center = new NotificationCenter(clock);
    const seen = watch(center);

    center.clear();
    for (let index = 1; index <= 51; index++) {
      clock.set(index);
      center.notify({ title: `aviso ${index}` });
    }

    expect(seen.list).toHaveLength(50);
    expect(seen.list[0]).toEqual({ id: 51, title: "aviso 51", at: 51 });

    center.clear();
    expect(seen.list).toEqual([]);
  });

  it("guarda descrição, ícone e tom do aviso", () => {
    const center = new NotificationCenter(new FakeClock());
    const seen = watch(center);

    center.notify({ title: "Tempo esgotado", body: "Terminou.", icon: "timer", tone: "coral" });

    expect(seen.list[0]).toMatchObject({ body: "Terminou.", icon: "timer", tone: "coral" });
  });

  it("dispensa um aviso só, e ignora um id que não existe", () => {
    const center = new NotificationCenter(new FakeClock());
    const seen = watch(center);
    center.notify({ title: "a" });
    center.notify({ title: "b" });
    const changes = seen.changes;

    center.dismiss(99);
    expect(seen.changes).toBe(changes);

    center.dismiss(1);
    expect(seen.list.map((notification) => notification.title)).toEqual(["b"]);
  });

  it("formata a hora do aviso", () => {
    expect(formatTimeOfDay(new Date(2026, 0, 1, 9, 5).getTime())).toBe("09:05");
  });
});
