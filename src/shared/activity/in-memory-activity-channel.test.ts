import { beforeEach, describe, expect, it } from "vitest";

import type { Activity } from "./activity";
import { InMemoryActivityChannel } from "./in-memory-activity-channel";
import { actionId, activityId, anActivity, sourceId } from "./testing/activity-fixtures";

const play = { id: actionId("play"), label: "Tocar" };

let channel: InMemoryActivityChannel;
let seen: readonly Activity[];

const ids = () => seen.map((activity) => activity.id);

beforeEach(() => {
  channel = new InMemoryActivityChannel();
  channel.subscribe((activities) => {
    seen = activities;
  });
});

describe("start, update e end", () => {
  it("publica as Activities vivas na ordem de início", () => {
    channel.start(anActivity("a"));
    channel.start(anActivity("b"));
    channel.update(anActivity("a", { content: { title: "novo" } }));

    expect(ids()).toEqual(["a", "b"]);
    expect(seen[0]?.content.title).toBe("novo");
  });

  it("torna mais recente uma Activity iniciada de novo", () => {
    channel.start(anActivity("a"));
    channel.start(anActivity("b"));
    channel.start(anActivity("a"));

    expect(ids()).toEqual(["b", "a"]);
  });

  it("ignora update e end de Activity desconhecida", () => {
    channel.update(anActivity("a"));
    channel.end(activityId("a"));

    expect(seen).toEqual([]);
  });

  it("remove no end", () => {
    channel.start(anActivity("a"));
    channel.end(activityId("a"));

    expect(seen).toEqual([]);
  });

  it("para de avisar quem cancelou a assinatura", () => {
    let calls = 0;
    const unsubscribe = channel.subscribe(() => calls++);
    unsubscribe();
    channel.start(anActivity("a"));

    expect(calls).toBe(1);
  });
});

describe("Actions", () => {
  const invoked: string[] = [];

  beforeEach(() => {
    invoked.length = 0;
    channel.onActionInvoked(sourceId("media"), (id, action) =>
      invoked.push(`media:${id}:${action}`),
    );
    channel.onActionInvoked(sourceId("timer"), (id, action) =>
      invoked.push(`timer:${id}:${action}`),
    );
  });

  it("roteia só para a origem dona da Activity", () => {
    channel.start(anActivity("a", { source: sourceId("media"), actions: [play] }));
    channel.invokeAction(activityId("a"), play.id);

    expect(invoked).toEqual(["media:a:play"]);
  });

  it("descarta em silêncio Action em Activity encerrada ou não declarada", () => {
    channel.start(anActivity("a", { source: sourceId("media"), actions: [play] }));
    channel.invokeAction(activityId("a"), actionId("next"));
    channel.end(activityId("a"));
    channel.invokeAction(activityId("a"), play.id);

    expect(invoked).toEqual([]);
  });

  it("para de rotear para quem cancelou a assinatura", () => {
    const calls: string[] = [];
    channel.onActionInvoked(sourceId("test"), () => calls.push("x"))();
    channel.start(anActivity("a", { actions: [play] }));
    channel.invokeAction(activityId("a"), play.id);

    expect(calls).toEqual([]);
  });
});

describe("Dismiss", () => {
  const dismissed: string[] = [];

  beforeEach(() => {
    dismissed.length = 0;
    channel.onDismissed(sourceId("test"), (id) => dismissed.push(id));
    channel.onDismissed(sourceId("other"), () => dismissed.push("other"));
  });

  it("encerra a Activity dispensável e avisa a origem", () => {
    channel.start(anActivity("a"));
    channel.dismiss(activityId("a"));

    expect(seen).toEqual([]);
    expect(dismissed).toEqual(["a"]);
  });

  it("respeita dismissible: false e ignora desconhecidas", () => {
    channel.start(anActivity("a", { dismissible: false }));
    channel.dismiss(activityId("a"));
    channel.dismiss(activityId("b"));

    expect(ids()).toEqual(["a"]);
    expect(dismissed).toEqual([]);
  });
});
