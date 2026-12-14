import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { from } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BoardStore } from "../application/board-store";
import { InMemoryBoardRepository } from "../application/testing/in-memory-board-repository";
import type { Boards, ItemKind, ItemSpec } from "../domain/board";
import { BoardView } from "./BoardView";

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: query.includes("reduced-motion") }) as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const clock: ItemSpec = {
  kind: "clock" as ItemKind,
  label: "Relógio",
  minColumns: 1,
  maxColumns: 2,
  defaultColumns: 2,
  removable: true,
};

it("coloca, redimensiona e tira um Widget no Customize", () => {
  const store = new BoardStore({
    repository: new InMemoryBoardRepository(),
    catalog: { home: [clock], widgets: [clock] },
    defaults: { home: [], widgets: [] },
  });

  render(() => {
    const boards = from<Boards>((set) => store.subscribe((next) => set(() => next)));

    return (
      <BoardView
        board={boards()?.home ?? []}
        specs={[clock]}
        customizing
        renderItem={(kind) => <span>conteúdo {kind}</span>}
        onAdd={(kind, index) => store.add("home", kind, index)}
        onRemove={(kind) => store.remove("home", kind)}
        onMove={(kind, index) => store.move("home", kind, index)}
        onResize={(kind, columns) => store.resize("home", kind, columns)}
        onCustomize={() => {}}
        onCancel={() => {}}
        onDone={() => {}}
      />
    );
  });

  fireEvent.click(screen.getByRole("button", { name: "Relógio" }));
  const content = screen.getByText("conteúdo clock");

  fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowLeft" });
  expect(store.boards.home).toEqual([{ kind: "clock", columns: 1 }]);
  expect(screen.getByText("conteúdo clock")).toBe(content);

  fireEvent.click(screen.getByRole("button", { name: "Tirar Relógio" }));
  expect(screen.getByText("6 colunas")).toBeDefined();
});
