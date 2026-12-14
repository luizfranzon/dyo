import type { Boards } from "../domain/board";

export interface BoardRepository {
  load(): Boards | null;
  save(boards: Boards): void;
}
