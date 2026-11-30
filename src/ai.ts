import {
  AI,
  AI_IDS,
  EXPLORER_DEPTH,
  MAX_EXPLORERS,
  PLOT_COLS,
  UNDER_ROWS,
} from "./config";
import type { AiId, PlayerId } from "./config";
import { islands, routeClean, routeMessy } from "./geo";
import { pipeKey } from "./geo";
import type { Match } from "./match";
import { pathToAnyTank } from "./pipes";
import { fullestTankRatio, gasStored } from "./queries";
import type { Plot } from "./types";

/** One build action per thought, then a fresh look at the two factory prices. */
export function tickAi(match: Match, dt: number): void {
  if (match.state.phase !== "play") return;
  for (const id of AI_IDS) {
    const memory = match.state.ai[id];
    memory.nextThink -= dt;
    if (memory.nextThink > 0) continue;
    memory.nextThink = AI[id].think;
    trade(match, id);
    if (repair(match, id)) continue;
    if (fixLayout(match, id)) continue;
    if (explore(match, id)) continue;
    if (detect(match, id)) continue;
    if (AI[id].side && buildSide(match, id)) continue;
    if (placeWell(match, id)) continue;
    if (!AI[id].side && buildSide(match, id) && match.state.players[id].cash > 900) continue;
    if (placeTank(match, id)) continue;
    if (placePipe(match, id)) continue;
    if (placeCart(match, id)) continue;
  }
}

function trade(match: Match, id: AiId): void {
  const cfg = AI[id];
  const prices = match.state.prices;
  const best = Math.max(prices.left, prices.right);
  let threshold: number = cfg.sellAt;
  if (match.state.time >= cfg.clearAt) threshold = cfg.clearPrice;
  else if (fullestTankRatio(match.state, id) >= cfg.tankPressure) threshold = Math.min(threshold, cfg.pressurePrice);

  const openLeft = best >= threshold && prices.left >= threshold && prices.left >= prices.right - 0.021;
  const openRight = best >= threshold && prices.right >= threshold && prices.right >= prices.left - 0.021;
  match.setSell(id, "left", openLeft);
  match.setSell(id, "right", openRight);

  const player = match.state.players[id];
  if (player.ore >= 8 && prices.ore >= 9) match.sellOre(id);
  if (gasStored(match.state, id) >= 30 && prices.gas >= 0.55) match.sellGas(id);
}

function repair(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const warning = match.state.warning;
  if (warning && warning.owner === id && match.rng.chance(cfg.repairBurst)) {
    return match.tryRepair(id, warning.c, warning.r).ok;
  }
  const burst = match.state.pipes.find((pipe) => pipe.owner === id && pipe.burst);
  if (burst && match.rng.chance(cfg.repairBurst)) return match.tryRepair(id, burst.c, burst.r).ok;
  return false;
}

function fixLayout(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  if (!cfg.messy) return false;
  const memory = match.state.ai[id];
  const bad = match.state.pipes.filter((pipe) => {
    if (pipe.owner !== id) return false;
    const kind = match.state.leak[pipeKey(pipe.r, pipe.c)];
    return kind === "span" || kind === "uturn" || kind === "detour";
  });
  if (bad.length === 0) {
    memory.fixAt = null;
    return false;
  }
  if (memory.fixAt === null) {
    memory.fixAt = match.state.time + cfg.fixDelay;
    return false;
  }
  if (match.state.time < memory.fixAt) return false;

  const spur = bad.find((pipe) => pipe.uturn && degree(match, pipe.c, pipe.r) <= 1);
  if (spur) {
    memory.fixAt = null;
    return match.tryDemolish(id, spur.c, spur.r).ok;
  }
  const span = bad.find((pipe) => match.state.leak[pipeKey(pipe.r, pipe.c)] === "span" && pipe.r > 0);
  if (span) {
    memory.fixAt = null;
    return match.tryPipe(id, [{ c: span.c, r: span.r - 1 }]).ok;
  }
  memory.fixAt = null;
  return false;
}

function explore(match: Match, id: AiId): boolean {
  const active = match.state.explorers.filter((job) => job.owner === id).length;
  if (active >= Math.min(2, MAX_EXPLORERS)) return false;
  for (const plot of owned(match, id)) {
    if (plotHasFlag(match, id, plot)) continue;
    if (match.state.explorers.some((job) => job.owner === id && job.col >= plot.col0 && job.col < plot.col0 + PLOT_COLS)) {
      continue;
    }
    if ((match.state.ai[id].exploreTries[plot.index] ?? 0) >= 2) continue;
    const col = exploreColumn(match, id, plot);
    if (col === undefined) continue;
    if (match.tryExplorer(id, col).ok) {
      match.state.ai[id].exploreTries[plot.index] = (match.state.ai[id].exploreTries[plot.index] ?? 0) + 1;
      return true;
    }
  }
  return false;
}

function detect(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const memory = match.state.ai[id];
  if (memory.detectorsUsed >= cfg.detectors) return false;
  if (plotFlags(match, id).length > 0 && !cfg.side) return false;
  for (const plot of owned(match, id)) {
    for (const row of [2, 5, 7]) {
      for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) {
        if (match.state.revealed[id][row]?.[c]) continue;
        if (match.tryDetector(id, c, row).ok) {
          memory.detectorsUsed += 1;
          return true;
        }
      }
    }
  }
  return false;
}

function placeWell(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const wells = match.state.wells.filter((well) => well.owner === id);
  if (wells.length >= cfg.maxWells) return false;
  const choices = flaggedColumns(match, id).filter((col) => groundFree(match, col) && match.oilFieldForWell(id, col));
  if (choices.length === 0) return false;
  choices.sort((a, b) => fieldScore(match, id, b) - fieldScore(match, id, a));
  const groups = islands(ownCols(match, id));
  const focus = focusGroup(match, id, groups);
  const picked = choices.find((col) => focus.includes(col)) ?? choices[0]!;
  return match.tryWell(id, picked).ok;
}

function placeTank(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const wells = match.state.wells.filter((well) => well.owner === id);
  if (wells.length === 0) return false;
  const tanks = match.state.tanks.filter((tank) => tank.owner === id);
  const want = cfg.side ? cfg.maxTanks : Math.min(cfg.maxTanks, wells.length);
  if (tanks.length >= want) return false;
  const wellCols = wells.map((well) => well.col);
  const group = islands(ownCols(match, id)).find((cols) => wellCols.some((col) => cols.includes(col))) ?? [];
  const free = group.filter((col) => groundFree(match, col));
  if (free.length === 0) return false;
  const target = cfg.messy ? free[free.length - 1]! : medianNear(free, wellCols);
  return match.tryTank(id, target).ok;
}

function placePipe(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const wells = match.state.wells.filter((well) => well.owner === id);
  const tankCols = match.state.tanks.filter((tank) => tank.owner === id).map((tank) => tank.col);
  for (const well of wells) {
    if (pathToAnyTank(match.state.pipes, id, well.col, tankCols)) continue;
    const tank = nearest(well.col, tankCols.filter((col) => sameIsland(match, id, well.col, col)));
    if (tank === undefined) continue;
    const messy = cfg.messy && match.state.pipes.every((pipe) => pipe.owner !== id);
    const path = messy ? routeMessy(well.col, tank) : routeClean(well.col, tank);
    return match.tryPipe(id, path).ok;
  }
  return false;
}

function placeCart(match: Match, id: AiId): boolean {
  const cfg = AI[id];
  const carts = match.state.carts.filter((cart) => cart.owner === id);
  if (carts.length >= cfg.maxCarts) return false;
  const tankCols = match.state.tanks.filter((tank) => tank.owner === id).map((tank) => tank.col);
  const linked = match.state.wells.some(
    (well) => well.owner === id && pathToAnyTank(match.state.pipes, id, well.col, tankCols),
  );
  if (!linked) return false;
  const col = ownCols(match, id).find((candidate) => groundFree(match, candidate));
  if (col === undefined) return false;
  return match.tryCart(id, col).ok;
}

function buildSide(match: Match, id: AiId): boolean {
  const order: ("gas" | "ore")[] = AI[id].side ? ["gas", "ore"] : ["ore"];
  for (const kind of order) {
    for (const plot of owned(match, id)) {
      for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) {
        if (!groundFree(match, c)) continue;
        for (let r = 0; r < UNDER_ROWS; r++) {
          const field = match.state.cellField[r]?.[c];
          if (!field || field.kind !== kind || field.remaining <= 0.5) continue;
          if (!match.state.revealed[id][r]?.[c]) continue;
          if (match.state.rigs.some((rig) => rig.fieldId === field.id)) continue;
          if (match.tryRig(id, c, kind).ok) return true;
        }
      }
    }
  }
  return false;
}

function exploreColumn(match: Match, id: PlayerId, plot: Plot): number | undefined {
  const cols: number[] = [];
  for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) cols.push(c);
  const unseen = cols.filter((col) => {
    if (!groundFree(match, col)) return false;
    for (let r = 0; r < EXPLORER_DEPTH; r++) if (match.state.revealed[id][r]?.[col]) return false;
    return true;
  });
  return unseen[Math.floor(unseen.length / 2)] ?? cols.find((col) => groundFree(match, col));
}

function owned(match: Match, id: PlayerId): Plot[] {
  return match.state.plots.filter((plot) => plot.owner === id);
}

function ownCols(match: Match, id: PlayerId): number[] {
  const cols: number[] = [];
  for (const plot of owned(match, id)) {
    for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) cols.push(c);
  }
  return cols;
}

function groundFree(match: Match, col: number): boolean {
  return (
    !match.state.wells.some((well) => well.col === col) &&
    !match.state.tanks.some((tank) => tank.col === col) &&
    !match.state.carts.some((cart) => cart.homeCol === col) &&
    !match.state.rigs.some((rig) => rig.col === col) &&
    !match.state.explorers.some((job) => job.col === col)
  );
}

function plotHasFlag(match: Match, id: PlayerId, plot: Plot): boolean {
  for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) if (match.state.flags[id][c]) return true;
  return false;
}

function plotFlags(match: Match, id: PlayerId): number[] {
  return flaggedColumns(match, id);
}

function flaggedColumns(match: Match, id: PlayerId): number[] {
  const cols: number[] = [];
  match.state.flags[id].forEach((flagged, col) => {
    if (flagged) cols.push(col);
  });
  return cols;
}

function fieldScore(match: Match, id: PlayerId, col: number): number {
  const field = match.oilFieldForWell(id, col);
  return field ? field.initial : 0;
}

function focusGroup(match: Match, id: AiId, groups: number[][]): number[] {
  if (groups.length <= 1) return groups[0] ?? [];
  let best = groups[0]!;
  let score = -1;
  for (const group of groups) {
    let oil = 0;
    for (const col of group) oil = Math.max(oil, fieldScore(match, id, col));
    const tier = match.state.plots[Math.floor(group[0]! / PLOT_COLS)]?.tier;
    if (tier === "rich") oil += 5000;
    if (oil > score) {
      score = oil;
      best = group;
    }
  }
  return best;
}

function sameIsland(match: Match, id: PlayerId, a: number, b: number): boolean {
  return islands(ownCols(match, id)).some((group) => group.includes(a) && group.includes(b));
}

function nearest(from: number, cols: number[]): number | undefined {
  if (cols.length === 0) return undefined;
  return cols.slice().sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
}

function medianNear(free: number[], wells: number[]): number {
  const mid = wells.reduce((sum, col) => sum + col, 0) / wells.length;
  return free.slice().sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]!;
}

function degree(match: Match, c: number, r: number): number {
  const owner = match.state.pipes.find((pipe) => pipe.c === c && pipe.r === r)?.owner;
  if (!owner) return 0;
  let count = 0;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    if (match.state.pipes.some((pipe) => pipe.owner === owner && pipe.c === c + dc && pipe.r === r + dr)) count++;
  }
  return count;
}
