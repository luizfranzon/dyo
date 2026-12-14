import type { Brand } from "@shared/kernel/brand";

export type ItemKind = Brand<string, "ItemKind">;

export type BoardId = "home" | "widgets";

export const MAX_COLUMNS = 6;

export interface ItemSpec {
  readonly kind: ItemKind;
  readonly label: string;
  readonly minColumns: number;
  readonly maxColumns: number;
  readonly defaultColumns: number;
  readonly removable: boolean;
  readonly icon?: string;
  readonly tone?: "violet" | "coral" | "teal";
}

export interface BoardItem {
  readonly kind: ItemKind;
  readonly columns: number;
}

export type Board = readonly BoardItem[];

export type Boards = Readonly<Record<BoardId, Board>>;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const usedColumns = (board: Board): number =>
  board.reduce((total, item) => total + item.columns, 0);

export const freeColumns = (board: Board): number => MAX_COLUMNS - usedColumns(board);

const has = (board: Board, kind: ItemKind): boolean => board.some((item) => item.kind === kind);

export const canAdd = (board: Board, spec: ItemSpec): boolean =>
  !has(board, spec.kind) && freeColumns(board) >= spec.minColumns;

export const addItem = (board: Board, spec: ItemSpec, index = board.length): Board => {
  if (!canAdd(board, spec)) return board;

  const columns = Math.min(spec.defaultColumns, freeColumns(board));

  return board.toSpliced(index, 0, { kind: spec.kind, columns });
};

export const removeItem = (board: Board, spec: ItemSpec): Board => {
  if (!spec.removable || !has(board, spec.kind)) return board;

  return board.filter((item) => item.kind !== spec.kind);
};

export const moveItem = (board: Board, kind: ItemKind, index: number): Board => {
  const from = board.findIndex((item) => item.kind === kind);
  const item = board[from];
  const to = clamp(index, 0, board.length - 1);
  if (!item || from === to) return board;

  return board.toSpliced(from, 1).toSpliced(to, 0, item);
};

export const resizeItem = (board: Board, spec: ItemSpec, columns: number): Board => {
  const item = board.find((candidate) => candidate.kind === spec.kind);
  if (!item) return board;

  const max = Math.min(spec.maxColumns, item.columns + freeColumns(board));
  const next = clamp(columns, spec.minColumns, max);
  if (next === item.columns) return board;

  return board.map((candidate) => (candidate === item ? { ...item, columns: next } : candidate));
};

export const resizeAtSeam = (
  board: Board,
  specs: readonly ItemSpec[],
  kind: ItemKind,
  columns: number,
): Board => {
  const index = board.findIndex((item) => item.kind === kind);
  const item = board[index];
  const spec = specs.find((candidate) => candidate.kind === kind);
  if (!item || !spec) return board;

  const neighbour = board[index + 1];
  const neighbourSpec = specs.find((candidate) => candidate.kind === neighbour?.kind);
  if (!neighbour || !neighbourSpec) return resizeItem(board, spec, columns);

  const wanted = clamp(columns, spec.minColumns, spec.maxColumns) - item.columns;
  const free = freeColumns(board);
  const delta =
    wanted > 0
      ? Math.min(wanted, free + neighbour.columns - neighbourSpec.minColumns)
      : Math.max(wanted, -(item.columns - spec.minColumns));
  if (delta === 0) return board;

  const neighbourColumns =
    delta > 0
      ? neighbour.columns - Math.max(delta - free, 0)
      : Math.min(neighbour.columns - delta, neighbourSpec.maxColumns);

  return board.map((candidate, position) => {
    if (position === index) return { ...item, columns: item.columns + delta };
    if (position === index + 1) return { ...neighbour, columns: neighbourColumns };

    return candidate;
  });
};

export const restoreBoard = (saved: Board, specs: readonly ItemSpec[]): Board => {
  const missing = specs.filter((spec) => !spec.removable && !has(saved, spec.kind));
  let board: Board = missing.map((spec) => ({ kind: spec.kind, columns: spec.minColumns }));

  for (const item of saved) {
    const spec = specs.find((candidate) => candidate.kind === item.kind);
    if (!spec || !canAdd(board, spec)) continue;

    const max = Math.min(spec.maxColumns, freeColumns(board));
    board = [...board, { kind: item.kind, columns: clamp(item.columns, spec.minColumns, max) }];
  }

  return missing.reduce((result, spec) => resizeItem(result, spec, spec.defaultColumns), board);
};
