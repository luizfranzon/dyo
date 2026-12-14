import { beforeEach, describe, expect, it } from "vitest";

import type { Boards, ItemKind, ItemSpec } from "../domain/board";
import { BoardStore } from "./board-store";
import { InMemoryBoardRepository } from "./testing/in-memory-board-repository";

const kind = (name: string) => name as ItemKind;
const spec = (name: string): ItemSpec => ({
  kind: kind(name),
  label: name,
  minColumns: 1,
  maxColumns: 3,
  defaultColumns: 2,
  removable: true,
});

const catalog = { home: [spec("clock"), spec("timer")], widgets: [spec("clock")] };
const defaults: Boards = { home: [], widgets: [{ kind: kind("clock"), columns: 2 }] };

let repository: InMemoryBoardRepository;
let store: BoardStore;

beforeEach(() => {
  repository = new InMemoryBoardRepository();
  store = new BoardStore({ repository, catalog, defaults });
});

describe("BoardStore", () => {
  it("começa do padrão ou do que foi salvo", () => {
    expect(store.boards).toEqual(defaults);

    const saved = { home: [{ kind: kind("timer"), columns: 3 }], widgets: [] };
    const restored = new BoardStore({
      repository: new InMemoryBoardRepository(saved),
      catalog,
      defaults,
    });

    expect(restored.boards).toEqual(saved);
  });

  it("salva e avisa a cada mudança, sem misturar as grades", () => {
    const seen: number[] = [];
    store.subscribe((boards) => seen.push(boards.home.length));

    store.add("home", kind("clock"));
    store.add("home", kind("timer"), 0);
    store.move("home", kind("timer"), 1);
    store.resize("home", kind("clock"), 3);
    store.remove("home", kind("timer"));

    expect(seen).toEqual([0, 1, 2, 2, 2, 1]);
    expect(repository.saved?.home).toEqual([{ kind: "clock", columns: 3 }]);
    expect(store.boards.widgets).toEqual(defaults.widgets);
  });

  it("no rascunho, mostra as mudanças e só salva ao confirmar", () => {
    store.beginDraft();
    store.beginDraft();
    store.add("home", kind("clock"));
    expect(store.boards.home).toHaveLength(1);
    expect(repository.saved).toBeNull();

    store.commit();
    expect(store.drafting).toBe(false);
    expect(repository.saved?.home).toEqual([{ kind: "clock", columns: 2 }]);
  });

  it("descartar o rascunho volta ao que era, nas duas grades", () => {
    const seen: number[] = [];
    store.subscribe((boards) => seen.push(boards.home.length + boards.widgets.length));
    store.beginDraft();
    store.add("home", kind("clock"));
    store.remove("widgets", kind("clock"));

    store.discard();
    expect(store.boards).toEqual(defaults);
    expect(repository.saved).toBeNull();
    expect(seen).toEqual([1, 2, 1, 1]);
  });

  it("confirmar ou descartar sem mudanças não faz nada", () => {
    const seen: number[] = [];
    store.subscribe(() => seen.push(1));
    store.commit();
    store.discard();
    store.beginDraft();
    store.commit();
    store.beginDraft();
    store.discard();

    expect(repository.saved).toBeNull();
    expect(seen).toEqual([1]);
  });

  it("ignora o que não muda nada", () => {
    store.add("widgets", kind("timer"));
    store.add("widgets", kind("clock"));

    expect(repository.saved).toBeNull();
  });
});
