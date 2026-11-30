import { PIPE_DETOUR_FACTOR, PIPE_SPAN_LIMIT, PIPE_TOUCH_R } from "./config";
import type { PlayerId } from "./config";
import { neighbors4, pipeKey, touchesBuilding } from "./geo";
import type { CellPos, LeakKind, Pipe } from "./types";

export interface LeakInputPipe {
  c: number;
  r: number;
  owner: PlayerId;
  uturn: boolean;
  burst: boolean;
}

export interface LeakEndpoint {
  owner: PlayerId;
  col: number;
}

/**
 * Deterministic 「铺设不合理」 marks.
 *
 * - uturn: the committed drag doubled back through a cell (180°).
 * - span: a straight run longer than PIPE_SPAN_LIMIT with no bend or branch.
 * - detour: the shortest well-to-tank route is longer than 1.8 × Manhattan.
 * - burst: a random break, or the warning that just became a break.
 *
 * Sharing a cell merges two draws into one branched network. That is a legal
 * branch, not a crossing fine. Pipes never enter another player's columns;
 * the caller rejects those cells and charges ILLEGAL_LAND_FINE.
 */
export function analyzeLeaks(
  pipes: readonly LeakInputPipe[],
  wells: readonly LeakEndpoint[],
  tanks: readonly LeakEndpoint[],
): Record<string, LeakKind> {
  const leak: Record<string, LeakKind> = {};
  for (const pipe of pipes) {
    if (pipe.burst) leak[pipeKey(pipe.r, pipe.c)] = "burst";
    else if (pipe.uturn) leak[pipeKey(pipe.r, pipe.c)] = "uturn";
  }
  const owners = new Set(pipes.map((pipe) => pipe.owner));
  for (const owner of owners) {
    const mine = pipes.filter((pipe) => pipe.owner === owner);
    markSpans(mine, leak);
    markDetours(
      mine,
      wells.filter((well) => well.owner === owner),
      tanks.filter((tank) => tank.owner === owner),
      leak,
    );
  }
  return leak;
}

export function pathToColumn(
  pipes: readonly LeakInputPipe[],
  owner: PlayerId,
  fromCol: number,
  toCol: number,
): CellPos[] | null {
  const start = pipes.find((pipe) => pipe.owner === owner && touchesBuilding(pipe, fromCol));
  const goal = pipes.find((pipe) => pipe.owner === owner && touchesBuilding(pipe, toCol));
  if (!start || !goal) return null;
  return shortest(pipes, owner, start, (cell) => cell.c === goal.c && cell.r === goal.r);
}

export function pathToAnyTank(
  pipes: readonly LeakInputPipe[],
  owner: PlayerId,
  fromCol: number,
  tankCols: readonly number[],
): { path: CellPos[]; tankCol: number } | null {
  if (tankCols.length === 0) return null;
  const start = pipes.find((pipe) => pipe.owner === owner && touchesBuilding(pipe, fromCol));
  if (!start) return null;
  const goals = new Set(tankCols.map((col) => pipeKey(PIPE_TOUCH_R, col)));
  const path = shortest(pipes, owner, start, (cell) => goals.has(pipeKey(cell.r, cell.c)));
  if (!path) return null;
  const end = path[path.length - 1]!;
  return { path, tankCol: end.c };
}

function shortest(
  pipes: readonly LeakInputPipe[],
  owner: PlayerId,
  start: CellPos,
  isGoal: (cell: CellPos) => boolean,
): CellPos[] | null {
  const mine = new Set(
    pipes.filter((pipe) => pipe.owner === owner).map((pipe) => pipeKey(pipe.r, pipe.c)),
  );
  if (!mine.has(pipeKey(start.r, start.c))) return null;
  const queue: CellPos[] = [start];
  const prev = new Map<string, string | null>();
  prev.set(pipeKey(start.r, start.c), null);
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    if (isGoal(cell)) return rebuild(prev, cell);
    for (const next of neighbors4(cell)) {
      const key = pipeKey(next.r, next.c);
      if (!mine.has(key) || prev.has(key)) continue;
      prev.set(key, pipeKey(cell.r, cell.c));
      queue.push(next);
    }
  }
  return null;
}

function rebuild(prev: Map<string, string | null>, goal: CellPos): CellPos[] {
  const out: CellPos[] = [];
  let key: string | null = pipeKey(goal.r, goal.c);
  while (key) {
    const [r, c] = key.split(":").map(Number);
    out.push({ r: r!, c: c! });
    key = prev.get(key) ?? null;
  }
  out.reverse();
  return out;
}

function markSpans(pipes: readonly LeakInputPipe[], leak: Record<string, LeakKind>): void {
  const set = new Set(pipes.map((pipe) => pipeKey(pipe.r, pipe.c)));
  const vertical = new Set<string>();
  const horizontal = new Set<string>();
  for (const pipe of pipes) {
    const up = set.has(pipeKey(pipe.r - 1, pipe.c));
    const down = set.has(pipeKey(pipe.r + 1, pipe.c));
    const left = set.has(pipeKey(pipe.r, pipe.c - 1));
    const right = set.has(pipeKey(pipe.r, pipe.c + 1));
    if ((up || down) && !left && !right) vertical.add(pipeKey(pipe.r, pipe.c));
    if ((left || right) && !up && !down) horizontal.add(pipeKey(pipe.r, pipe.c));
    // A lone cell or a corner or a junction is a support, not part of a straight span.
  }
  const byRow = new Map<number, number[]>();
  const byCol = new Map<number, number[]>();
  for (const pipe of pipes) {
    if (horizontal.has(pipeKey(pipe.r, pipe.c))) {
      const list = byRow.get(pipe.r) ?? [];
      list.push(pipe.c);
      byRow.set(pipe.r, list);
    }
    if (vertical.has(pipeKey(pipe.r, pipe.c))) {
      const list = byCol.get(pipe.c) ?? [];
      list.push(pipe.r);
      byCol.set(pipe.c, list);
    }
  }
  for (const [row, cols] of byRow) markRun(cols, (col) => pipeKey(row, col), leak);
  for (const [col, rows] of byCol) markRun(rows, (row) => pipeKey(row, col), leak);
}

function markRun(
  coords: number[],
  keyAt: (coord: number) => string,
  leak: Record<string, LeakKind>,
): void {
  const sorted = [...coords].sort((a, b) => a - b);
  let run: number[] = [];
  const flush = () => {
    if (run.length > PIPE_SPAN_LIMIT) {
      for (let i = 0; i < run.length; i++) {
        const dist = Math.min(i, run.length - 1 - i);
        if (dist > 2) {
          const key = keyAt(run[i]!);
          if (!leak[key]) leak[key] = "span";
        }
      }
    }
    run = [];
  };
  for (const coord of sorted) {
    if (run.length > 0 && coord !== run[run.length - 1]! + 1) flush();
    run.push(coord);
  }
  flush();
}

function markDetours(
  pipes: readonly LeakInputPipe[],
  wells: readonly LeakEndpoint[],
  tanks: readonly LeakEndpoint[],
  leak: Record<string, LeakKind>,
): void {
  if (tanks.length === 0) return;
  const tankCols = tanks.map((tank) => tank.col);
  for (const well of wells) {
    const found = pathToAnyTank(pipes, well.owner, well.col, tankCols);
    if (!found) continue;
    const manhattan = Math.abs(well.col - found.tankCol);
    const edges = found.path.length - 1;
    const limit = PIPE_DETOUR_FACTOR * manhattan;
    if (edges <= limit) continue;
    const keep = Math.floor(limit);
    for (let i = keep + 1; i < found.path.length; i++) {
      const cell = found.path[i]!;
      const key = pipeKey(cell.r, cell.c);
      if (!leak[key]) leak[key] = "detour";
    }
  }
}

export function uturnCells(path: readonly CellPos[]): Set<string> {
  const bad = new Set<string>();
  for (let i = 2; i < path.length; i++) {
    const a = path[i - 2]!;
    const b = path[i - 1]!;
    const c = path[i]!;
    if (a.c === c.c && a.r === c.r) bad.add(pipeKey(b.r, b.c));
  }
  return bad;
}

export function asPipe(pipe: Pipe): LeakInputPipe {
  return pipe;
}
