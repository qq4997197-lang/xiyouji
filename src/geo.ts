import { MAP_COLS, PIPE_ROWS, PIPE_TOUCH_R, PLOT_COLS } from "./config";
import type { CellPos } from "./types";

export function pipeKey(r: number, c: number): string {
  return `${r}:${c}`;
}

export function plotIndexOf(col: number): number {
  if (col < 0 || col >= MAP_COLS) return -1;
  return Math.floor(col / PLOT_COLS);
}

export function inPipe(cell: CellPos): boolean {
  return cell.r >= 0 && cell.r < PIPE_ROWS && cell.c >= 0 && cell.c < MAP_COLS;
}

export function inUnder(row: number, col: number): boolean {
  return row >= 0 && row < 10 && col >= 0 && col < MAP_COLS;
}

export function neighbors4(cell: CellPos): CellPos[] {
  return [
    { c: cell.c + 1, r: cell.r },
    { c: cell.c - 1, r: cell.r },
    { c: cell.c, r: cell.r + 1 },
    { c: cell.c, r: cell.r - 1 },
  ];
}

export function touchesBuilding(pipe: CellPos, col: number): boolean {
  return pipe.r === PIPE_TOUCH_R && pipe.c === col;
}

/** Groups sorted columns into contiguous islands. Pipes cannot cross a gap. */
export function islands(cols: number[]): number[][] {
  const sorted = [...cols].sort((a, b) => a - b);
  const out: number[][] = [];
  for (const col of sorted) {
    const last = out[out.length - 1];
    if (last && col === last[last.length - 1]! + 1) last.push(col);
    else out.push([col]);
  }
  return out;
}

export function orthoBetween(from: CellPos, to: CellPos): CellPos[] {
  const out: CellPos[] = [];
  let c = from.c;
  let r = from.r;
  const sc = Math.sign(to.c - c);
  const sr = Math.sign(to.r - r);
  let guard = 0;
  while ((c !== to.c || r !== to.r) && guard < 80) {
    guard++;
    if (Math.abs(to.c - c) >= Math.abs(to.r - r) && c !== to.c) c += sc;
    else r += sr;
    out.push({ c, r });
  }
  return out;
}

/** Short, jogged route on the pipe lattice. Breaks straight runs before they leak. */
export function routeClean(c0: number, c1: number): CellPos[] {
  if (Math.abs(c1 - c0) <= 5) return routeStraight(c0, c1, PIPE_TOUCH_R);
  return routeJog(c0, c1);
}

export function routeStraight(c0: number, c1: number, row = PIPE_TOUCH_R): CellPos[] {
  const path: CellPos[] = [];
  const dir = c1 >= c0 ? 1 : -1;
  for (let c = c0; c !== c1 + dir; c += dir) path.push({ c, r: row });
  return path;
}

export function routeJog(c0: number, c1: number): CellPos[] {
  const path: CellPos[] = [];
  const dir = c1 >= c0 ? 1 : -1;
  let c = c0;
  let r = PIPE_TOUCH_R;
  const push = (cc: number, rr: number) => {
    const last = path[path.length - 1];
    if (last && last.c === cc && last.r === rr) return;
    path.push({ c: cc, r: rr });
  };
  push(c, r);
  let sinceJog = 0;
  while (c !== c1) {
    if (sinceJog >= 4) {
      const nextRow = r === PIPE_TOUCH_R ? PIPE_TOUCH_R - 1 : PIPE_TOUCH_R;
      push(c, nextRow);
      r = nextRow;
      sinceJog = 0;
    }
    c += dir;
    push(c, r);
    sinceJog++;
  }
  while (r < PIPE_TOUCH_R) {
    r += 1;
    push(c, r);
  }
  return path;
}

/**
 * Straight trunk plus a one-cell spur that doubles back.
 * The spur is marked as a U-turn when the path is committed.
 * A long trunk also trips the span rule until somebody adds a branch.
 */
export function routeMessy(c0: number, c1: number): CellPos[] {
  const path = routeStraight(c0, c1, PIPE_TOUCH_R);
  if (path.length === 0) return path;
  const mid = path[Math.floor(path.length / 2)]!;
  if (mid.r > 0) {
    path.push({ c: mid.c, r: mid.r - 1 });
    path.push({ c: mid.c, r: mid.r });
  }
  return path;
}
