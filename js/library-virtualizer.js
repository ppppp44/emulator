// Pure window calculations for RETROWEB's large-library renderer.
// itemHeight is the rendered card/row height without the CSS grid gap.
export function computeLibraryWindow({
  totalItems,
  scrollOffset = 0,
  viewportSize = 0,
  itemHeight,
  columns = 1,
  gap = 0,
  overscanRows = 2
}) {
  const total = Math.max(0, Math.floor(Number(totalItems) || 0));
  const safeColumns = Math.max(1, Math.floor(Number(columns) || 1));
  const safeItemHeight = Math.max(1, Number(itemHeight) || 1);
  const safeGap = Math.max(0, Number(gap) || 0);
  const rows = Math.ceil(total / safeColumns);

  if (!total) {
    return { startIndex: 0, endIndex: 0, startRow: 0, endRow: 0, totalRows: 0, topSpacer: 0, bottomSpacer: 0, columns: safeColumns };
  }

  const extent = safeItemHeight + safeGap;
  const offset = Math.max(0, Number(scrollOffset) || 0);
  const viewport = Math.max(1, Number(viewportSize) || 1);
  const firstVisible = Math.min(rows - 1, Math.floor(offset / extent));
  const lastVisibleExclusive = Math.min(rows, Math.max(firstVisible + 1, Math.ceil((offset + viewport) / extent)));
  const overscan = Math.max(0, Math.floor(Number(overscanRows) || 0));
  const startRow = Math.max(0, firstVisible - overscan);
  const endRow = Math.min(rows, Math.max(startRow + 1, lastVisibleExclusive + overscan));
  const startIndex = Math.min(total, startRow * safeColumns);
  const endIndex = Math.min(total, endRow * safeColumns);

  // A spacer is itself a grid row. Its own height plus the adjoining grid gap
  // must equal the omitted rows and all of their inter-row gaps.
  const spacerHeight = omittedRows => omittedRows > 0
    ? Math.max(0, omittedRows * safeItemHeight + (omittedRows - 1) * safeGap)
    : 0;

  return {
    startIndex,
    endIndex,
    startRow,
    endRow,
    totalRows: rows,
    topSpacer: spacerHeight(startRow),
    bottomSpacer: spacerHeight(rows - endRow),
    columns: safeColumns
  };
}
