import * as v from "valibot";

import type { BoardRepository } from "../application/board-repository";
import type { Boards, ItemKind } from "../domain/board";

const KEY = "dyo.boards.v1";

const item = v.object({
  kind: v.pipe(
    v.string(),
    v.transform((kind) => kind as ItemKind),
  ),
  columns: v.pipe(v.number(), v.integer()),
});

const boards = v.object({ home: v.array(item), widgets: v.array(item) });

export class LocalStorageBoardRepository implements BoardRepository {
  load(): Boards | null {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;

    try {
      return v.parse(boards, JSON.parse(raw));
    } catch (error) {
      console.error("Grades salvas ilegíveis; usando o padrão", error);

      return null;
    }
  }

  save(value: Boards): void {
    localStorage.setItem(KEY, JSON.stringify(value));
  }
}
