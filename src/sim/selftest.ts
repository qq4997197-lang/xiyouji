/**
 * Headless check of the match rules. A scripted careful player should beat a
 * scripted leaker, and both matches must zero unsold stock when the clock ends.
 */
import { FIRST_LINE_COST, OIL_PRICE_MAX, OIL_PRICE_MIN, STARTING_CASH } from "../config";
import { pipeKey, routeClean, routeStraight } from "../geo";
import { Match } from "../match";
import { analyzeLeaks } from "../pipes";
import { crudeStored, gasStored } from "../queries";
import type { CellPos } from "../types";

function assert(cond: boolean, message: string): void {
  if (!cond) throw new Error(message);
}

function unitPipes(): void {
  assert(FIRST_LINE_COST === 560, `first line cost is ${FIRST_LINE_COST}, expected 560`);
  const straight = [];
  for (let c = 0; c < 10; c++) straight.push({ c, r: 2, owner: "you" as const, uturn: false, burst: false });
  const span = analyzeLeaks(straight, [{ owner: "you", col: 0 }], [{ owner: "you", col: 9 }]);
  assert(Object.values(span).includes("span"), "a 10-cell straight pipe should leak for span");

  const match = new Match(3);
  match.setPaused(false);
  assert(match.state.players.you.cash === 1500, `newbie cash ${match.state.players.you.cash}`);
  assert(match.state.plots.filter((plot) => plot.owner === "you").length === 2, "player plot count");
  const before = match.state.players.you.fines;
  const crossed: CellPos[] = [
    { c: 15, r: 2 },
    { c: 14, r: 2 },
  ];
  match.tryPipe("you", crossed);
  assert(match.state.players.you.fines >= before + 40, "unowned land should fine");
  assert(!match.state.pipes.some((pipe) => pipe.c === 14), "unowned cell was placed");

  const bend: CellPos[] = [
    { c: 16, r: 2 },
    { c: 17, r: 2 },
    { c: 16, r: 2 },
  ];
  match.tryPipe("you", bend);
  assert(match.state.leak[pipeKey(2, 17)] === "uturn", "180° path should mark a uturn");
}

function driveGood(match: Match): void {
  const me = "you" as const;
  const plots = match.state.plots.filter((plot) => plot.owner === me);
  const exploring = match.state.explorers.filter((job) => job.owner === me);
  if (exploring.length < 2) {
    for (const plot of plots) {
      const seen = [0, 1, 2, 3].some((row) =>
        Array.from({ length: 5 }, (_, i) => plot.col0 + i).some((col) => match.state.revealed.you[row]?.[col]),
      );
      if (seen) continue;
      const col = plot.col0 + 2;
      if (match.tryExplorer(me, col).ok) break;
    }
  }

  const wells = () => match.state.wells.filter((well) => well.owner === me);
  const tanks = () => match.state.tanks.filter((tank) => tank.owner === me);
  const carts = () => match.state.carts.filter((cart) => cart.owner === me);
  const free = () =>
    plots
      .flatMap((plot) => Array.from({ length: 5 }, (_, i) => plot.col0 + i))
      .filter(
        (col) =>
          !match.state.wells.some((well) => well.col === col) &&
          !match.state.tanks.some((tank) => tank.col === col) &&
          !match.state.carts.some((cart) => cart.homeCol === col) &&
          !match.state.rigs.some((rig) => rig.col === col) &&
          !match.state.explorers.some((job) => job.col === col),
      );

  if (wells().length < 5) {
    const drilled = new Set(wells().map((well) => well.fieldId));
    const flagged: number[] = [];
    match.state.flags.you.forEach((flag, col) => {
      const field = match.oilFieldForWell(me, col);
      if (flag && field && !drilled.has(field.id) && free().includes(col)) flagged.push(col);
    });
    flagged.sort((a, b) => (match.oilFieldForWell(me, b)?.initial ?? 0) - (match.oilFieldForWell(me, a)?.initial ?? 0));
    if (flagged[0] !== undefined) match.tryWell(me, flagged[0]);
  }

  const tankGoal = wells().length >= 4 ? 3 : wells().length > 0 ? 2 : 0;
  if (tanks().length < tankGoal) {
    const col = free()[0];
    if (col !== undefined) match.tryTank(me, col);
  }

  const tankCols = tanks().map((tank) => tank.col);
  for (const well of wells()) {
    const linked = tankCols.some((col) => Math.abs(col - well.col) < 40);
    if (!linked || tankCols.length === 0) break;
    const goal = tankCols.slice().sort((a, b) => Math.abs(a - well.col) - Math.abs(b - well.col))[0]!;
    const already = match.state.pipes.some((pipe) => pipe.owner === me && pipe.c === well.col && pipe.r === 2)
      && match.state.pipes.some((pipe) => pipe.owner === me && pipe.c === goal && pipe.r === 2);
    if (already) continue;
    match.tryPipe(me, routeClean(well.col, goal));
    break;
  }

  const wantCarts = match.state.time >= 360 ? 3 : wells().length >= 3 ? 2 : wells().length > 0 ? 1 : 0;
  if (carts().length < wantCarts && tanks().length > 0) {
    const col = free()[0];
    if (col !== undefined) match.tryCart(me, col);
  }

  if (match.state.warning?.owner === me) match.tryRepair(me, match.state.warning.c, match.state.warning.r);
  const burst = match.state.pipes.find((pipe) => pipe.owner === me && pipe.burst);
  if (burst) match.tryRepair(me, burst.c, burst.r);
  const layout = match.state.pipes.find((pipe) => {
    if (pipe.owner !== me) return false;
    const kind = match.state.leak[pipeKey(pipe.r, pipe.c)];
    return kind === "span" || kind === "detour" || kind === "uturn";
  });
  if (layout) {
    const kind = match.state.leak[pipeKey(layout.r, layout.c)];
    if (kind === "span" && layout.r > 0) match.tryPipe(me, [{ c: layout.c, r: layout.r - 1 }]);
    else if (kind === "uturn") match.tryDemolish(me, layout.c, layout.r);
  }

  const best = Math.max(match.state.prices.left, match.state.prices.right);
  const ratio = Math.max(0, ...tanks().map((tank) => tank.stored / 600));
  const clear = match.state.time >= 392;
  const sell = clear || best >= 1.06 || (ratio >= 0.62 && best >= 0.78);
  match.setSell(me, "left", sell && match.state.prices.left >= match.state.prices.right - 0.02 && (clear || match.state.prices.left >= 0.5));
  match.setSell(me, "right", sell && match.state.prices.right >= match.state.prices.left - 0.02 && (clear || match.state.prices.right >= 0.5));
  if (!sell) {
    match.setSell(me, "left", false);
    match.setSell(me, "right", false);
  }

  if (match.state.players.you.ore >= 10) match.sellOre(me);
  if (gasStored(match.state, me) >= 20) match.sellGas(me);
}

function driveSloppy(match: Match): void {
  const me = "you" as const;
  const ownedCols = match.state.plots
    .filter((item) => item.owner === me)
    .flatMap((item) => Array.from({ length: 5 }, (_, k) => item.col0 + k));
  const free = ownedCols.filter(
    (col) =>
      !match.state.wells.some((well) => well.col === col) &&
      !match.state.tanks.some((tank) => tank.col === col) &&
      !match.state.carts.some((cart) => cart.homeCol === col) &&
      !match.state.explorers.some((job) => job.col === col),
  );
  const myWells = match.state.wells.filter((well) => well.owner === me);
  const myExplorers = match.state.explorers.filter((job) => job.owner === me);
  if (myExplorers.length === 0 && myWells.length === 0 && !match.state.flags.you.some(Boolean)) {
    const col = free[1] ?? free[0];
    if (col !== undefined) match.tryExplorer(me, col);
  }
  const flag = ownedCols.find((col) => match.state.flags.you[col] && free.includes(col));
  if (flag !== undefined && myWells.length < 1) match.tryWell(me, flag);
  if (myWells.length > 0 && match.state.tanks.every((tank) => tank.owner !== me)) {
    const far = free[free.length - 1];
    if (far !== undefined) match.tryTank(me, far);
  }
  const well = myWells[0];
  const tank = match.state.tanks.find((item) => item.owner === me);
  if (well && tank && !match.state.pipes.some((pipe) => pipe.owner === me && pipe.c === tank.col)) {
    const path = routeStraight(well.col, tank.col, 2);
    path.push({ c: tank.col, r: 1 }, { c: tank.col, r: 2 });
    match.tryPipe(me, path);
  }
  if (match.state.carts.every((cart) => cart.owner !== me) && tank) {
    const col = free.find((candidate) => candidate !== tank.col);
    if (col !== undefined) match.tryCart(me, col);
  }
  if (match.state.time > 20 && match.state.time < 23) {
    const edge = ownedCols[0]!;
    match.tryPipe(me, [
      { c: edge, r: 2 },
      { c: edge - 1, r: 2 },
    ]);
  }
  match.setSell(me, "left", true);
  match.setSell(me, "right", true);
}

interface RunStats {
  profit: number;
  rank: number;
  fines: number;
  oil: number;
  expired: number;
  minPrice: number;
  maxPrice: number;
  highShare: number;
}

function run(seed: number, policy: "good" | "sloppy"): RunStats {
  const match = new Match(seed);
  match.setPaused(false);
  let next = 0;
  let samples = 0;
  let high = 0;
  let minPrice = 99;
  let maxPrice = 0;
  while (match.state.phase === "play") {
    if (match.state.time + 1e-6 >= next) {
      if (policy === "good") driveGood(match);
      else driveSloppy(match);
      next += 1.2;
    }
    minPrice = Math.min(minPrice, match.state.prices.left, match.state.prices.right);
    maxPrice = Math.max(maxPrice, match.state.prices.left, match.state.prices.right);
    if (match.state.prices.left >= 1.1 || match.state.prices.right >= 1.1) high++;
    samples++;
    match.advanceGame(0.2);
  }
  for (const id of ["you", "tiezhu", "shufen", "fugui"] as const) {
    assert(crudeStored(match.state, id) < 0.5, `${policy} ${id} still holds crude`);
    assert(match.state.players[id].ore < 0.5, `${policy} ${id} still holds ore`);
    assert(gasStored(match.state, id) < 0.5, `${policy} ${id} still holds gas`);
    const player = match.state.players[id];
    const breakdown = player.oilRevenue + player.oreRevenue + player.gasRevenue + player.bonus - player.spent - player.fines;
    const profit = player.cash - STARTING_CASH;
    assert(Math.abs(breakdown - profit) < 1.5, `${policy} ${id} books ${breakdown} vs cash profit ${profit}`);
  }
  const summary = match.summary();
  assert(summary.rows.every((row, i) => i === 0 || row.profit <= summary.rows[i - 1]!.profit + 0.01), "rank order");
  const you = summary.you;
  return {
    profit: you.profit,
    rank: you.rank,
    fines: you.fines,
    oil: you.oilSold,
    expired: you.expiredOil,
    minPrice,
    maxPrice,
    highShare: high / Math.max(1, samples),
  };
}

function main(): void {
  unitPipes();
  const seeds = [1, 2, 3, 4, 5, 7, 11, 21];
  let goodTop = 0;
  let sloppyLast = 0;
  console.log("seed  good¥  rank  oil   fine  exp   sloppy¥ rank  oil   fine  exp   price");
  for (const seed of seeds) {
    const good = run(seed, "good");
    const sloppy = run(seed, "sloppy");
    assert(good.minPrice >= OIL_PRICE_MIN - 0.001 && good.maxPrice <= OIL_PRICE_MAX + 0.001, "price band");
    assert(good.profit > sloppy.profit, `seed ${seed}: careful ${good.profit} should beat sloppy ${sloppy.profit}`);
    if (good.rank <= 2) goodTop++;
    if (sloppy.rank === 4) sloppyLast++;
    const price = `${good.minPrice.toFixed(2)}-${good.maxPrice.toFixed(2)} hi ${(good.highShare * 100).toFixed(0)}%`;
    console.log(
      `${String(seed).padStart(4)}  ${Math.round(good.profit).toString().padStart(5)}  ${good.rank}     ${Math.round(good.oil).toString().padStart(4)}  ${Math.round(good.fines).toString().padStart(4)}  ${Math.round(good.expired).toString().padStart(4)}   ${Math.round(sloppy.profit).toString().padStart(6)}  ${sloppy.rank}     ${Math.round(sloppy.oil).toString().padStart(4)}  ${Math.round(sloppy.fines).toString().padStart(4)}  ${Math.round(sloppy.expired).toString().padStart(4)}   ${price}`,
    );
  }
  console.log(`careful top-2: ${goodTop}/${seeds.length}, sloppy last: ${sloppyLast}/${seeds.length}`);
  assert(goodTop >= 5, "a careful player should finish top 2 on most seeds");
  assert(sloppyLast >= 4, "a sloppy leaker should finish last on at least half the seeds");
  console.log("sim ok");
}

main();
