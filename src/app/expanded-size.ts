import type { BoardStore } from "../features/board/application/board-store";
import { MAX_COLUMNS, usedColumns } from "../features/board/domain/board";
import { COLUMN_GAP, COLUMN_WIDTH } from "../features/board/presentation/BoardView";
import type { ExpandedSizeProvider } from "../features/island/application/expanded-size";
import { expandedMetrics } from "./config";

const widthOf = (columns: number): number => {
  const { padding, minWidth } = expandedMetrics;
  const row = columns * COLUMN_WIDTH + (columns - 1) * COLUMN_GAP;

  return Math.max(row + 2 * padding, minWidth);
};

export const boardExpandedSize = (boards: BoardStore): ExpandedSizeProvider => ({
  sizeFor: (tab, customizing) => {
    const { height, customizingHeight, minWidth, emptyColumns } = expandedMetrics;

    if (tab === "notifications") return { width: minWidth, height };
    if (tab === "mixer") return { width: widthOf(MAX_COLUMNS), height };
    if (customizing) return { width: widthOf(MAX_COLUMNS), height: customizingHeight };

    return { width: widthOf(usedColumns(boards.boards[tab]) || emptyColumns), height };
  },
  onSizeChanged: (listener) => boards.subscribe(() => listener()),
});
