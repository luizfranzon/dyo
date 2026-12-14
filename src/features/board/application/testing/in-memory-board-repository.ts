import type { Boards } from "../../domain/board";
import type { BoardRepository } from "../board-repository";

export class InMemoryBoardRepository implements BoardRepository {
  constructor(public saved: Boards | null = null) {}

  load(): Boards | null {
    return this.saved;
  }

  save(boards: Boards): void {
    this.saved = boards;
  }
}
