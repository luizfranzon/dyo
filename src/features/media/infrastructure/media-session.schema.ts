import * as v from "valibot";

export const snapshotSchema = v.nullable(
  v.object({
    sourceAppId: v.string(),
    title: v.string(),
    artist: v.string(),
    album: v.string(),
    status: v.picklist(["playing", "paused", "stopped", "other"]),
    positionMs: v.number(),
    durationMs: v.number(),
    canPlay: v.boolean(),
    canPause: v.boolean(),
    canNext: v.boolean(),
    canPrevious: v.boolean(),
    artwork: v.nullable(v.pipe(v.string(), v.startsWith("data:image/"))),
  }),
);
