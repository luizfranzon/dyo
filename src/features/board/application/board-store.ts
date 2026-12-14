import { ObservableValue } from "@shared/state/observable-value";

import {
  addItem,
  type Board,
  type BoardId,
  type Boards,
  type ItemKind,
  type ItemSpec,
  moveItem,
  removeItem,
  resizeAtSeam,
  restoreBoard,
} from "../domain/board";
import type { BoardRepository } from "./board-repository";

export interface BoardStoreDeps {
  readonly repository: BoardRepository;
  readonly catalog: Readonly<Record<BoardId, readonly ItemSpec[]>>;
  readonly defaults: Boards;
}

export class BoardStore {
  private readonly state: ObservableValue<Boards>;
  private draftBase: Boards | null = null;

  constructor(private readonly deps: BoardStoreDeps) {
    const saved = deps.repository.load() ?? deps.defaults;

    this.state = new ObservableValue({
      home: restoreBoard(saved.home, deps.catalog.home),
      widgets: restoreBoard(saved.widgets, deps.catalog.widgets),
    });
  }

  get boards(): Boards {
    return this.state.value;
  }

  subscribe(listener: (boards: Boards) => void): () => void {
    return this.state.subscribe(listener);
  }

  specs(id: BoardId): readonly ItemSpec[] {
    return this.deps.catalog[id];
  }

  add(id: BoardId, kind: ItemKind, index?: number): void {
    this.change(id, kind, (board, spec) => addItem(board, spec, index));
  }

  remove(id: BoardId, kind: ItemKind): void {
    this.change(id, kind, removeItem);
  }

  move(id: BoardId, kind: ItemKind, index: number): void {
    this.change(id, kind, (board) => moveItem(board, kind, index));
  }

  resize(id: BoardId, kind: ItemKind, columns: number): void {
    this.change(id, kind, (board) => resizeAtSeam(board, this.specs(id), kind, columns));
  }

  beginDraft(): void {
    this.draftBase ??= this.boards;
  }

  get drafting(): boolean {
    return this.draftBase !== null;
  }

  commit(): void {
    if (!this.draftBase) return;

    if (this.boards !== this.draftBase) this.deps.repository.save(this.boards);
    this.draftBase = null;
  }

  discard(): void {
    const base = this.draftBase;
    if (!base) return;

    this.draftBase = null;
    if (base !== this.boards) this.state.set(base);
  }

  private change(id: BoardId, kind: ItemKind, edit: (board: Board, spec: ItemSpec) => Board): void {
    const spec = this.specs(id).find((candidate) => candidate.kind === kind);
    if (!spec) return;

    const board = this.boards[id];
    const next = edit(board, spec);
    if (next === board) return;

    const boards = { ...this.boards, [id]: next };
    if (!this.drafting) this.deps.repository.save(boards);
    this.state.set(boards);
  }
}
