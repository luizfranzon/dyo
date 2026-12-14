import { anActivity } from "@shared/activity/testing/activity-fixtures";
import { describe, expect, it } from "vitest";

import { buildQueue } from "./activity-queue";
import { INITIAL_STATE, type IslandEvent, type IslandState, transition } from "./island-state";
import { byPriorityThenRecency } from "./selection-policy";

const low = anActivity("low", { priority: 1 });
const high = anActivity("high", { priority: 5 });

const changed = (...activities: (typeof low)[]): IslandEvent => ({
  type: "activitiesChanged",
  activities,
});

const run = (...events: IslandEvent[]): IslandState =>
  events.reduce(
    (state, event) => transition(state, event, byPriorityThenRecency).state,
    INITIAL_STATE,
  );

const effectsOf = (state: IslandState, type: "pointerEntered" | "pointerLeft") =>
  transition(state, { type }, byPriorityThenRecency).effects;

const clicked: IslandEvent = { type: "clicked" };
const start: IslandEvent = { type: "customizeStarted" };

const step = (delta: 1 | -1): IslandEvent => ({ type: "featuredStepped", delta });

const tab = (name: IslandState["tab"]): IslandEvent => ({ type: "tabSelected", tab: name });

const endEffects = (...events: IslandEvent[]) =>
  transition(run(...events), { type: "customizeEnded" }, byPriorityThenRecency).effects;

describe("seleção da Primary Activity", () => {
  it("escolhe a maior prioridade e deixa o resto Pending", () => {
    expect(buildQueue([high, low], byPriorityThenRecency)).toEqual({
      primary: high,
      pending: [low],
    });
  });

  it("no empate, escolhe a mais recente", () => {
    const newer = anActivity("newer", { priority: 5 });

    expect(byPriorityThenRecency([high, newer])).toBe(newer);
  });

  it("não escolhe nada sem Activities", () => {
    expect(buildQueue([], byPriorityThenRecency).primary).toBeNull();
  });
});

describe("estados da Island", () => {
  it("fica Idle sem Primary Activity e Compact com uma", () => {
    expect(run(changed()).mode).toBe("idle");
    expect(run(changed(low)).mode).toBe("compact");
    expect(run(changed(low), changed()).mode).toBe("idle");
  });

  it("expande por clique ou quando o hover vence", () => {
    expect(run(changed(low), { type: "clicked" }).mode).toBe("expanded");
    expect(run(changed(low), { type: "hoverElapsed" }).mode).toBe("expanded");
  });

  it("expande mesmo sem nada acontecendo", () => {
    expect(run({ type: "clicked" }).mode).toBe("expanded");
    expect(effectsOf(run(), "pointerEntered")).toEqual(["startHover"]);
  });

  it("recolhe quando a saída do mouse vence", () => {
    const expanded = run(changed(low), { type: "clicked" });

    expect(effectsOf(run(changed(low)), "pointerEntered")).toEqual(["startHover"]);
    expect(effectsOf(expanded, "pointerEntered")).toEqual(["cancelLeave"]);
    expect(effectsOf(expanded, "pointerLeft")).toEqual(["cancelHover", "startLeave"]);
    expect(effectsOf(run(changed(low)), "pointerLeft")).toEqual(["cancelHover"]);
    expect(run(changed(low), { type: "clicked" }, { type: "leaveElapsed" }).mode).toBe("compact");
    expect(run(changed(low), { type: "leaveElapsed" }).mode).toBe("compact");
  });

  it("em Expanded, o Activity Slot não troca sozinho", () => {
    const events: IslandEvent[] = [changed(low), { type: "clicked" }, changed(low, high)];

    expect(run(...events)).toMatchObject({ featured: low, primary: high });
    expect(run(...events, { type: "leaveElapsed" })).toMatchObject({
      featured: null,
      primary: high,
    });
  });

  it("em Expanded, atualiza o conteúdo da Primary Activity", () => {
    const updated = { ...low, content: { title: "novo" } };

    expect(run(changed(low), { type: "clicked" }, changed(updated)).featured).toBe(updated);
  });

  it("troca na hora se a Activity mostrada encerrar", () => {
    const state = run(changed(low), { type: "clicked" }, changed(high));

    expect(state).toMatchObject({ mode: "expanded", featured: high });
    expect(run(changed(low), { type: "clicked" }, changed()).mode).toBe("expanded");
  });
});

describe("Secondary Activity", () => {
  it("é a segunda em prioridade", () => {
    expect(run(changed(low, high))).toMatchObject({ primary: high, secondary: low });
    expect(run(changed(low)).secondary).toBeNull();
  });
});

describe("Activity Slot", () => {
  it("passa pelas Activities vivas em carrossel", () => {
    expect(run(changed(low, high), clicked).featured).toBe(high);
    expect(run(changed(low, high), clicked, step(1)).featured).toBe(low);
    expect(run(changed(low, high), clicked, step(-1)).featured).toBe(low);
    expect(run(changed(low, high), clicked, step(1), step(1)).featured).toBe(high);
  });

  it("não passa com menos de duas", () => {
    expect(run(changed(low), clicked, step(1)).featured).toBe(low);
    expect(run(changed(low, high), step(1)).featured).toBeNull();
  });
});

describe("abas e Customize", () => {
  it("volta para a Home ao recolher", () => {
    expect(run(clicked, tab("widgets")).tab).toBe("widgets");
    expect(run(clicked, tab("widgets"), { type: "leaveElapsed" }).tab).toBe("home");
    expect(run(tab("widgets")).tab).toBe("home");
  });

  it("não recolhe durante o Customize", () => {
    const state = run(clicked, start, { type: "pointerLeft" }, { type: "leaveElapsed" });

    expect(state).toMatchObject({ mode: "expanded", customizing: true });
    expect(effectsOf(run(clicked, start), "pointerLeft")).toEqual(["cancelHover"]);
  });

  it("só começa em Expanded e fora das Notificações", () => {
    expect(run(start).customizing).toBe(false);
    expect(run(clicked, tab("notifications"), start).customizing).toBe(false);
    expect(run(clicked, start, tab("widgets")).customizing).toBe(true);
    expect(run(clicked, start, tab("notifications")).customizing).toBe(false);
  });

  it("o Mixer também não tem grade para customizar", () => {
    expect(run(clicked, tab("mixer"), start).customizing).toBe(false);
    expect(run(clicked, start, tab("mixer")).customizing).toBe(false);
  });

  it("ao sair com o mouse fora, marca o recolhimento", () => {
    expect(endEffects(clicked, start)).toEqual(["startSlowLeave"]);
    expect(endEffects(clicked, { type: "pointerEntered" }, start)).toEqual([]);
    expect(endEffects(clicked)).toEqual([]);
  });
});
