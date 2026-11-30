import {
  FIELD_OIL,
  GAS_AMOUNT,
  GAS_CHANCE,
  LAND_PRICE,
  MAP_COLS,
  ORE_AMOUNT,
  ORE_CHANCE,
  PLAYER_NAME,
  PLOT_COLS,
  PLOT_COUNT,
  STARTING_CASH,
  TIER_OIL,
  UNDER_ROWS,
} from "./config";
import type { LandTier, PlayerId } from "./config";
import type { Rng } from "./rng";
import type { Field, Player, Plot } from "./types";

const BASE_OWNERS: PlayerId[] = [
  "fugui",
  "tiezhu",
  "tiezhu",
  "you",
  "you",
  "shufen",
  "shufen",
  "fugui",
];

export interface GeneratedWorld {
  plots: Plot[];
  fields: Field[];
  cellField: (Field | null)[][];
  players: Record<PlayerId, Player>;
}

/**
 * Newbie deal: the human always receives the two center plots, both mid tier, at 500 each.
 * The three AI keep two plots apiece. 铁柱 is biased to a rich plot, 淑芬 to a cheap one,
 * 富贵 holds one rich and one poor on the outer ends. Which of their plots is which is seeded.
 */
export function generateWorld(rng: Rng): GeneratedWorld {
  const flipped = rng.chance(0.5);
  const owners = flipped ? [...BASE_OWNERS].reverse() : BASE_OWNERS.slice();
  const tiers = assignTiers(owners, rng);
  const plots: Plot[] = owners.map((owner, index) => ({
    index,
    tier: tiers[index]!,
    owner,
    pricePaid: owner === "you" ? LAND_PRICE.mid : LAND_PRICE[tiers[index]!],
    col0: index * PLOT_COLS,
  }));

  const cellField: (Field | null)[][] = Array.from({ length: UNDER_ROWS }, () =>
    Array.from({ length: MAP_COLS }, () => null),
  );
  const fields: Field[] = [];
  let nextId = 1;
  const occupied = new Set<string>();

  for (const plot of plots) {
    const total = rng.int(TIER_OIL[plot.tier][0], TIER_OIL[plot.tier][1]);
    for (const amount of splitOil(total, plot.tier)) {
      const cells = grow(plot, rng.int(3, 5), rng, occupied, true);
      const field: Field = {
        id: nextId++,
        plot: plot.index,
        kind: "oil",
        cells,
        remaining: amount,
        initial: amount,
      };
      fields.push(field);
      for (const cell of cells) cellField[cell.r]![cell.c] = field;
    }
  }

  for (const plot of plots) {
    if (rng.chance(ORE_CHANCE)) plantSide(plot, "ore", rng.int(ORE_AMOUNT[0], ORE_AMOUNT[1]), rng, occupied, cellField, fields, () => nextId++);
    if (rng.chance(GAS_CHANCE)) plantSide(plot, "gas", rng.int(GAS_AMOUNT[0], GAS_AMOUNT[1]), rng, occupied, cellField, fields, () => nextId++);
  }
  ensureSide(plots, "ore", "you", rng, occupied, cellField, fields, () => nextId++);
  ensureSide(plots, "gas", "fugui", rng, occupied, cellField, fields, () => nextId++);

  const players = {} as Record<PlayerId, Player>;
  for (const id of ["you", "tiezhu", "shufen", "fugui"] as const) {
    const land = plots.filter((plot) => plot.owner === id).reduce((sum, plot) => sum + plot.pricePaid, 0);
    players[id] = makePlayer(id, land);
  }

  return { plots, fields, cellField, players };
}

function assignTiers(owners: PlayerId[], rng: Rng): LandTier[] {
  const tiers: LandTier[] = Array.from({ length: PLOT_COUNT }, () => "mid");
  const of = (id: PlayerId) =>
    owners.map((owner, index) => (owner === id ? index : -1)).filter((index) => index >= 0);

  const tie = of("tiezhu");
  const shu = of("shufen");
  const fu = of("fugui");
  const tieRich = rng.pick(tie);
  const fuRich = rng.pick(fu);
  const shuPoor = rng.pick(shu);
  const fuPoor = fu.find((index) => index !== fuRich) ?? fu[0]!;
  tiers[tieRich] = "rich";
  tiers[fuRich] = "rich";
  tiers[shuPoor] = "poor";
  tiers[fuPoor] = "poor";
  return tiers;
}

function splitOil(total: number, tier: LandTier): number[] {
  const max = FIELD_OIL[1];
  const count = tier === "poor" ? 1 : tier === "mid" ? 2 : total > 3200 ? 3 : 2;
  const parts = Array.from({ length: count }, () => 0);
  let left = total;
  let guard = 0;
  while (left > 0 && guard < 6000) {
    guard++;
    let progressed = false;
    for (let i = 0; i < count && left > 0; i++) {
      if (parts[i]! >= max) continue;
      parts[i] = parts[i]! + 1;
      left--;
      progressed = true;
    }
    if (!progressed) break;
  }
  return parts.filter((amount) => amount > 0);
}

function plantSide(
  plot: Plot,
  kind: "ore" | "gas",
  amount: number,
  rng: Rng,
  occupied: Set<string>,
  cellField: (Field | null)[][],
  fields: Field[],
  takeId: () => number,
): void {
  const cells = grow(plot, kind === "ore" ? rng.int(3, 5) : rng.int(3, 4), rng, occupied, true);
  if (cells.length === 0) return;
  const field: Field = {
    id: takeId(),
    plot: plot.index,
    kind,
    cells,
    remaining: amount,
    initial: amount,
  };
  fields.push(field);
  for (const cell of cells) cellField[cell.r]![cell.c] = field;
}

function ensureSide(
  plots: Plot[],
  kind: "ore" | "gas",
  owner: PlayerId,
  rng: Rng,
  occupied: Set<string>,
  cellField: (Field | null)[][],
  fields: Field[],
  takeId: () => number,
): void {
  const owned = plots.filter((plot) => plot.owner === owner);
  const has = fields.some((field) => field.kind === kind && owned.some((plot) => plot.index === field.plot));
  if (has) return;
  const plot = rng.pick(owned);
  const amount =
    kind === "ore" ? rng.int(ORE_AMOUNT[0], ORE_AMOUNT[1]) : rng.int(GAS_AMOUNT[0], GAS_AMOUNT[1]);
  plantSide(plot, kind, amount, rng, occupied, cellField, fields, takeId);
}

function grow(
  plot: Plot,
  size: number,
  rng: Rng,
  occupied: Set<string>,
  needShallow: boolean,
): { c: number; r: number }[] {
  const cols: number[] = [];
  for (let c = plot.col0; c < plot.col0 + PLOT_COLS; c++) cols.push(c);
  const openCols = cols.filter((col) => {
    for (let row = 0; row < UNDER_ROWS; row++) if (occupied.has(`${col},${row}`)) return false;
    return true;
  });
  for (let attempt = 0; attempt < 24; attempt++) {
    const seedC = rng.pick(openCols.length > 0 ? openCols : cols);
    const seedR = needShallow ? rng.int(0, 3) : rng.int(0, UNDER_ROWS - 1);
    if (occupied.has(`${seedC},${seedR}`)) continue;
    const cells = [{ c: seedC, r: seedR }];
    const seen = new Set([`${seedC},${seedR}`]);
    let guard = 0;
    while (cells.length < size && guard < 60) {
      guard++;
      const base = cells[rng.int(0, cells.length - 1)]!;
      const vertical = rng.shuffle([
        { dc: 0, dr: 1 },
        { dc: 0, dr: -1 },
      ]);
      const horizontal = rng.shuffle([
        { dc: 1, dr: 0 },
        { dc: -1, dr: 0 },
      ]);
      const dirs = rng.chance(0.72) ? vertical.concat(horizontal) : horizontal.concat(vertical);
      let grew = false;
      for (const dir of dirs) {
        const nc = base.c + dir.dc;
        const nr = base.r + dir.dr;
        const key = `${nc},${nr}`;
        if (nc < plot.col0 || nc >= plot.col0 + PLOT_COLS) continue;
        if (nr < 0 || nr >= UNDER_ROWS) continue;
        if (seen.has(key) || occupied.has(key)) continue;
        cells.push({ c: nc, r: nr });
        seen.add(key);
        grew = true;
        break;
      }
      if (!grew) break;
    }
    if (cells.length >= 2 && (!needShallow || cells.some((cell) => cell.r <= 3))) {
      for (const cell of cells) occupied.add(`${cell.c},${cell.r}`);
      return cells;
    }
  }
  return fallbackVein(plot, occupied);
}

function fallbackVein(plot: Plot, occupied: Set<string>): { c: number; r: number }[] {
  for (let offset = 0; offset < PLOT_COLS; offset++) {
    const c = plot.col0 + offset;
    const cells: { c: number; r: number }[] = [];
    for (let r = 0; r < 6; r++) {
      if (!occupied.has(`${c},${r}`)) cells.push({ c, r });
    }
    if (cells.length >= 2) {
      for (const cell of cells) occupied.add(`${cell.c},${cell.r}`);
      return cells;
    }
  }
  return [];
}

function makePlayer(id: PlayerId, land: number): Player {
  return {
    id,
    name: PLAYER_NAME[id],
    cash: money(STARTING_CASH - land),
    spent: land,
    fines: 0,
    oilSold: 0,
    oilRevenue: 0,
    oreSold: 0,
    oreRevenue: 0,
    gasSold: 0,
    gasRevenue: 0,
    ore: 0,
    bonus: 0,
    sellLeft: true,
    sellRight: true,
    overflowBucket: 0,
    leakTimer: 0,
    leakLost: 0,
    expiredOil: 0,
    expiredOre: 0,
    expiredGas: 0,
    brokeNoted: false,
  };
}

export function money(value: number): number {
  return Math.round(value * 100) / 100;
}
