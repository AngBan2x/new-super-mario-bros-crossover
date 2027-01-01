/** Cursor of the skin grids. AS3: messageBoxes/GridMenuBox (modifySelection, setSelection). */
export class GridState {
  index = 0;
  /** First row on screen. */
  top = 0;
  readonly count: number;
  readonly perRow: number;
  readonly visible: number;

  constructor(count: number, perRow: number, visible: number, index: number) {
    this.count = count; this.perRow = perRow; this.visible = visible;
    this.select(Math.max(0, index));
  }

  get rows(): number { return Math.ceil(this.count / this.perRow); }

  move(dc: number, dr: number): void {
    const n = this.perRow, col = this.index % n, row = Math.floor(this.index / n), rows = this.rows;
    const has = (c: number, r: number) => c >= 0 && c < n && r >= 0 && r * n + c < this.count;
    const inRow = (r: number) => Math.min(n, this.count - r * n);
    let c = col + dc, r = row + dr;
    if (!has(c, r)) {
      if (dc) { c = dc < 0 ? inRow(row) - 1 : 0; r = row; }
      else if (dr < 0) { if (has(col, rows - 1)) r = rows - 1; else { this.select(this.count - 1); return; } c = col; }
      else if (r < rows) { this.select(this.count - 1); return; }
      else r = 0;
    }
    this.select(r * n + c);
  }

  private select(i: number): void {
    this.index = i;
    const row = Math.floor(i / this.perRow);
    if (row < this.top) this.top = row;
    else if (row >= this.top + this.visible) this.top = row - this.visible + 1;
  }
}
