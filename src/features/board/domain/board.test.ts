import { describe, expect, it } from "vitest";

import {
  addItem,
  type Board,
  canAdd,
  freeColumns,
  type ItemKind,
  type ItemSpec,
  moveItem,
  removeItem,
  resizeAtSeam,
  resizeItem,
  restoreBoard,
} from "./board";

const spec = (name: string, overrides: Partial<ItemSpec> = {}): ItemSpec => ({
  kind: name as ItemKind,
  label: name,
  minColumns: 1,
  maxColumns: 3,
  defaultColumns: 2,
  removable: true,
  ...overrides,
});

const slot = spec("slot", {
  minColumns: 3,
  maxColumns: 6,
  defaultColumns: 4,
  removable: false,
});
const clock = spec("clock");
const timer = spec("timer", { minColumns: 2 });
const specs = [slot, clock, timer];

const board = (...items: [ItemSpec, number][]): Board =>
  items.map(([item, columns]) => ({ kind: item.kind, columns }));

describe("grade", () => {
  it("coloca um item no espaço que houver, na posição pedida", () => {
    const start = board([slot, 4]);

    expect(addItem(start, clock)).toEqual(board([slot, 4], [clock, 2]));
    expect(addItem(start, clock, 0)).toEqual(board([clock, 2], [slot, 4]));
    expect(addItem(board([slot, 5]), clock)).toEqual(board([slot, 5], [clock, 1]));
    expect(freeColumns(start)).toBe(2);
  });

  it("não repete um tipo nem passa de 6 colunas", () => {
    const start = board([slot, 5]);

    expect(canAdd(start, timer)).toBe(false);
    expect(addItem(start, timer)).toBe(start);
    expect(canAdd(start, slot)).toBe(false);
  });

  it("tira só o que pode ser tirado", () => {
    const start = board([slot, 4], [clock, 2]);

    expect(removeItem(start, clock)).toEqual(board([slot, 4]));
    expect(removeItem(start, slot)).toBe(start);
    expect(removeItem(start, timer)).toBe(start);
  });

  it("reordena", () => {
    const start = board([slot, 4], [clock, 2]);

    expect(moveItem(start, clock.kind, 0)).toEqual(board([clock, 2], [slot, 4]));
    expect(moveItem(start, clock.kind, 9)).toBe(start);
    expect(moveItem(start, timer.kind, 0)).toBe(start);
  });

  it("redimensiona dentro dos limites do tipo e do espaço livre", () => {
    const start = board([slot, 4], [clock, 1]);

    expect(resizeItem(start, slot, 9)).toEqual(board([slot, 5], [clock, 1]));
    expect(resizeItem(start, slot, 1)).toEqual(board([slot, 3], [clock, 1]));
    expect(resizeItem(start, clock, 1)).toBe(start);
    expect(resizeItem(start, timer, 2)).toBe(start);
  });

  it("pela alça, troca colunas com o vizinho da direita", () => {
    const full = board([slot, 4], [clock, 2]);

    expect(resizeAtSeam(full, specs, slot.kind, 5)).toEqual(board([slot, 5], [clock, 1]));
    expect(resizeAtSeam(full, specs, slot.kind, 9)).toEqual(board([slot, 5], [clock, 1]));
    expect(resizeAtSeam(board([slot, 5], [clock, 1]), specs, slot.kind, 3)).toEqual(
      board([slot, 3], [clock, 3]),
    );
    expect(resizeAtSeam(full, specs, slot.kind, 1)).toEqual(board([slot, 3], [clock, 3]));
  });

  it("pela alça, usa primeiro o espaço livre", () => {
    const start = board([slot, 3], [clock, 1]);

    expect(resizeAtSeam(start, specs, slot.kind, 5)).toEqual(board([slot, 5], [clock, 1]));
    expect(resizeAtSeam(start, specs, slot.kind, 6)).toEqual(board([slot, 5], [clock, 1]));
  });

  it("sem vizinho, a alça redimensiona no espaço livre", () => {
    const start = board([slot, 4], [clock, 1]);

    expect(resizeAtSeam(start, specs, clock.kind, 3)).toEqual(board([slot, 4], [clock, 2]));
    expect(resizeAtSeam(start, specs, timer.kind, 3)).toBe(start);
    expect(resizeAtSeam(start, [clock], slot.kind, 5)).toBe(start);
    expect(resizeAtSeam(start, [slot], slot.kind, 5)).toEqual(board([slot, 5], [clock, 1]));
    expect(resizeAtSeam(board([slot, 5], [clock, 1]), specs, slot.kind, 5)).toEqual(
      board([slot, 5], [clock, 1]),
    );
  });

  it("descarta do que foi salvo o que é desconhecido, repetido ou não cabe", () => {
    const saved = board([clock, 9], [spec("gone"), 2], [clock, 1], [slot, 3], [timer, 2]);

    expect(restoreBoard(saved, specs)).toEqual(board([clock, 3], [slot, 3]));
  });

  it("repõe o que não pode ser tirado", () => {
    expect(restoreBoard(board([clock, 2]), specs)).toEqual(board([slot, 4], [clock, 2]));
    expect(restoreBoard(board([clock, 2], [timer, 2]), specs)).toEqual(
      board([slot, 4], [clock, 2]),
    );
  });
});
