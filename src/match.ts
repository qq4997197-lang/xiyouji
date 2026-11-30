import { tickAi } from "./ai";
import {
  AI_IDS,
  BURST_CHANCE,
  BURST_FINE,
  BURST_GRACE_SECONDS,
  BURST_INTERVAL,
  BURST_WARNING_SECONDS,
  CART_CAPACITY,
  CART_COST,
  CART_LEG_SECONDS,
  DETECTOR_COST,
  DETECTOR_SIZE,
  EARLY_BONUS,
  EXPLORER_ACCURACY,
  EXPLORER_COST,
  EXPLORER_DEPTH,
  EXPLORER_RADIUS,
  EXPLORER_SECONDS,
  GAS_TANK_CAPACITY,
  GAS_RATE,
  GAS_WELL_COST,
  ILLEGAL_LAND_FINE,
  LEAK_DELIVERY,
  LEAK_FINE_BASE,
  LEAK_FINE_INTERVAL,
  LEAK_FINE_PER_BARREL,
  LEFT_DOOR_COL,
  MATCH_SECONDS,
  MAX_CARTS,
  MAX_EXPLORERS,
  MAX_TANKS,
  MONTH_COUNT,
  MONTH_SECONDS,
  ORE_RATE,
  ORE_RIG_COST,
  OVERFLOW_BARRELS,
  OVERFLOW_FINE,
  PIPE_COST,
  PLAYER_IDS,
  REPAIR_COST,
  REPAIR_SECONDS,
  RIGHT_DOOR_COL,
  SIDE_BUILD_SECONDS,
  SIM_STEP,
  STARTING_CASH,
  TANK_CAPACITY,
  TANK_COST,
  UNDER_ROWS,
  WELL_BUILD_SECONDS,
  WELL_COST,
  WELL_RATE,
} from "./config";
import type { PlayerId, Speed } from "./config";
import { inPipe, pipeKey, plotIndexOf } from "./geo";
import { analyzeLeaks, pathToAnyTank, uturnCells } from "./pipes";
import { advancePrices, createPrices } from "./prices";
import { crudeStored, gasStored } from "./queries";
import { Rng } from "./rng";
import type {
  ActionResult,
  Cart,
  CellPos,
  Field,
  FloatText,
  MatchState,
  Pipe,
  Player,
  ScoreRow,
  SellSide,
  Summary,
  Tank,
} from "./types";
import { generateWorld, money } from "./world";

const FAIL_PAUSED = "现在不能操作";

/**
 * Match rules, with rendering kept out. Phaser reads `state` and calls the try* methods.
 * Time only moves through `update` (real frames, scaled) or `advanceGame` (tests).
 */
export class Match {
  readonly state: MatchState;
  readonly rng: Rng;
  private floats: FloatText[] = [];
  private serial = 1;
  private acc = 0;

  constructor(seed = 1) {
    this.rng = new Rng(seed);
    const world = generateWorld(this.rng);
    const revealed = {} as MatchState["revealed"];
    const flags = {} as MatchState["flags"];
    for (const id of PLAYER_IDS) {
      revealed[id] = Array.from({ length: UNDER_ROWS }, () => Array.from({ length: 40 }, () => false));
      flags[id] = Array.from({ length: 40 }, () => false);
    }
    const ai = {} as MatchState["ai"];
    for (const id of AI_IDS) {
      ai[id] = { nextThink: id === "tiezhu" ? 1 : id === "shufen" ? 2.2 : 3.4, exploreTries: Array(8).fill(0), detectorsUsed: 0, fixAt: null };
    }
    this.state = {
      seed,
      time: 0,
      speed: 1,
      paused: true,
      phase: "play",
      plots: world.plots,
      fields: world.fields,
      cellField: world.cellField,
      revealed,
      flags,
      players: world.players,
      explorers: [],
      wells: [],
      tanks: [],
      carts: [],
      rigs: [],
      pipes: [],
      repairs: [],
      warning: null,
      nextBurstAt: BURST_GRACE_SECONDS,
      leak: {},
      prices: createPrices(this.rng),
      logs: [],
      ai,
      revealSerial: 1,
      monthWarned: false,
    };
  }

  update(realDt: number): void {
    if (this.state.paused || this.state.phase !== "play") return;
    const scaled = Math.min(Math.max(realDt, 0), 0.05) * this.state.speed;
    this.acc += scaled;
    let guard = 0;
    while (this.acc >= SIM_STEP && this.state.phase === "play" && guard < 5) {
      this.step(SIM_STEP);
      this.acc -= SIM_STEP;
      guard++;
    }
    if (this.state.phase !== "play") this.acc = 0;
  }

  /** Advance a fixed amount of game time. Used by the headless sim. */
  advanceGame(seconds: number): void {
    if (this.state.paused || this.state.phase !== "play") return;
    let left = Math.max(0, seconds);
    let guard = 0;
    while (left > 1e-6 && this.state.phase === "play" && guard < 20000) {
      const dt = Math.min(SIM_STEP, left);
      this.step(dt);
      left -= dt;
      guard++;
    }
  }

  setPaused(paused: boolean): void {
    if (this.state.phase !== "play") {
      this.state.paused = true;
      return;
    }
    this.state.paused = paused;
  }

  setSpeed(speed: Speed): void {
    this.state.speed = speed;
  }

  pullFloats(): FloatText[] {
    const batch = this.floats;
    this.floats = [];
    return batch;
  }

  summary(): Summary {
    const rows = PLAYER_IDS.map((id) => this.score(id)).sort((a, b) => {
      if (Math.abs(b.profit - a.profit) > 0.01) return b.profit - a.profit;
      return b.oilSold - a.oilSold;
    });
    rows.forEach((row, index) => {
      const prev = rows[index - 1];
      if (
        prev &&
        Math.abs(prev.profit - row.profit) <= 0.01 &&
        Math.abs(prev.oilSold - row.oilSold) < 0.01
      ) {
        row.rank = prev.rank;
      } else {
        row.rank = index + 1;
      }
    });
    return { seed: this.state.seed, rows, you: rows.find((row) => row.id === "you")! };
  }

  tryExplorer(owner: PlayerId, col: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col)) return this.fail(owner, "只能在自己的地上雇勘探员");
    if (!this.groundFree(col)) return this.fail(owner, "这一格已经有东西了");
    const active = this.state.explorers.filter((job) => job.owner === owner).length;
    if (active >= MAX_EXPLORERS) return this.fail(owner, "勘探员已经满员，最多 3 名");
    const player = this.player(owner);
    if (player.cash < EXPLORER_COST) return this.fail(owner, "钱不够雇勘探员");
    this.paySpend(player, EXPLORER_COST);
    this.state.explorers.push({ id: this.nid(), owner, col, left: EXPLORER_SECONDS });
    return this.ok(owner, "勘探员出发了", "info", col);
  }

  tryDetector(owner: PlayerId, col: number, underRow: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col) || underRow < 0 || underRow >= UNDER_ROWS) {
      return this.fail(owner, "探测仪要点在自己的地下格子上");
    }
    const cells = this.detectorCells(owner, col, underRow);
    if (cells.every((cell) => this.state.revealed[owner][cell.r]![cell.c])) {
      return this.fail(owner, "这一片已经看清了");
    }
    const player = this.player(owner);
    if (player.cash < DETECTOR_COST) return this.fail(owner, "钱不够用探测仪");
    this.paySpend(player, DETECTOR_COST);
    let found = 0;
    for (const cell of cells) {
      this.state.revealed[owner][cell.r]![cell.c] = true;
      const field = this.state.cellField[cell.r]![cell.c];
      if (field?.kind === "oil") {
        this.state.flags[owner][cell.c] = true;
        found++;
      }
    }
    this.state.revealSerial++;
    return this.ok(owner, found ? "探测仪标出了石油" : "探测仪没有看到石油", found ? "good" : "info", col);
  }

  tryWell(owner: PlayerId, col: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col)) return this.fail(owner, "只能在自己的地上打井");
    if (!this.groundFree(col)) return this.fail(owner, "这一格已经有东西了");
    const field = this.oilFieldForWell(owner, col);
    if (!field) return this.fail(owner, "要先在这格插上红旗");
    const player = this.player(owner);
    if (player.cash < WELL_COST) return this.fail(owner, "钱不够买磕头机");
    this.paySpend(player, WELL_COST);
    this.state.wells.push({
      id: this.nid(),
      owner,
      col,
      fieldId: field.id,
      buildLeft: WELL_BUILD_SECONDS,
    });
    return this.ok(owner, "磕头机开始安装", "info", col);
  }

  tryTank(owner: PlayerId, col: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col)) return this.fail(owner, "只能在自己的地上放油罐");
    if (!this.groundFree(col)) return this.fail(owner, "这一格已经有东西了");
    const count = this.state.tanks.filter((tank) => tank.owner === owner).length;
    if (count >= MAX_TANKS) return this.fail(owner, "油罐最多 3 座");
    const player = this.player(owner);
    if (player.cash < TANK_COST) return this.fail(owner, "钱不够买油罐");
    this.paySpend(player, TANK_COST);
    this.state.tanks.push({ id: this.nid(), owner, col, stored: 0 });
    return this.ok(owner, "储油罐立好了", "info", col);
  }

  tryCart(owner: PlayerId, col: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col)) return this.fail(owner, "只能把牛车停在自己的地上");
    if (!this.groundFree(col)) return this.fail(owner, "这一格已经有东西了");
    const count = this.state.carts.filter((cart) => cart.owner === owner).length;
    if (count >= MAX_CARTS) return this.fail(owner, "牛车最多 4 辆");
    const player = this.player(owner);
    if (player.cash < CART_COST) return this.fail(owner, "钱不够买牛车");
    this.paySpend(player, CART_COST);
    this.state.carts.push({
      id: this.nid(),
      owner,
      homeCol: col,
      phase: "idle",
      dest: null,
      cargo: 0,
      legLeft: 0,
    });
    return this.ok(owner, "牛车进场了", "info", col);
  }

  tryRig(owner: PlayerId, col: number, kind: "ore" | "gas"): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (!this.owns(owner, col)) return this.fail(owner, "只能在自己的地上建");
    if (!this.groundFree(col)) return this.fail(owner, "这一格已经有东西了");
    const field = this.sideField(owner, col, kind);
    if (!field) return this.fail(owner, kind === "ore" ? "这格底下没有探明的矿" : "这格底下没有探明的气");
    const cost = kind === "ore" ? ORE_RIG_COST : GAS_WELL_COST;
    const player = this.player(owner);
    if (player.cash < cost) return this.fail(owner, "钱不够");
    this.paySpend(player, cost);
    this.state.rigs.push({
      id: this.nid(),
      owner,
      col,
      fieldId: field.id,
      kind,
      stored: 0,
      buildLeft: SIDE_BUILD_SECONDS,
    });
    return this.ok(owner, kind === "ore" ? "矿架立好了" : "气井开始安装", "info", col);
  }

  tryPipe(owner: PlayerId, raw: CellPos[]): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (raw.length === 0) return this.fail(owner, "没有铺下管子");
    let crossed = false;
    const kept: CellPos[] = [];
    for (const cell of raw) {
      if (!inPipe(cell)) continue;
      if (!this.owns(owner, cell.c)) {
        crossed = true;
        break;
      }
      const last = kept[kept.length - 1];
      if (last && last.c === cell.c && last.r === cell.r) continue;
      if (last && Math.abs(last.c - cell.c) + Math.abs(last.r - cell.r) !== 1) break;
      kept.push(cell);
    }
    const player = this.player(owner);
    if (crossed) this.chargeFine(player, ILLEGAL_LAND_FINE, "铺进了别人的地");
    if (kept.length === 0) return { ok: crossed, msg: crossed ? "铺进了别人的地，被罚了款" : "管子要铺在自己的管网上" };

    const turns = uturnCells(kept);
    let placed = 0;
    let marked = false;
    for (const cell of kept) {
      const existing = this.pipeAt(cell.c, cell.r);
      const key = pipeKey(cell.r, cell.c);
      if (existing) {
        if (existing.owner === owner && turns.has(key)) {
          existing.uturn = true;
          marked = true;
        }
        continue;
      }
      if (player.cash < PIPE_COST) {
        if (owner === "you") this.pushLog("钱不够，管子只铺了一截", "bad");
        break;
      }
      const uturn = turns.has(key);
      this.paySpend(player, PIPE_COST);
      this.state.pipes.push({ c: cell.c, r: cell.r, owner, uturn, burst: false, flow: false });
      if (uturn) marked = true;
      placed++;
    }
    this.recomputeLeaks();
    const layoutBad = kept.some((cell) => {
      const kind = this.state.leak[pipeKey(cell.r, cell.c)];
      return kind === "uturn" || kind === "span" || kind === "detour";
    });
    if (placed === 0 && !marked && !layoutBad) {
      return { ok: false, msg: crossed ? "铺进了别人的地，罚款 40 元" : "这段已经铺过了" };
    }
    let msg = layoutBad || marked ? "这截铺设不合理，会漏油罚款" : `铺了 ${placed} 格管子`;
    if (crossed) msg = "铺进了别人的地，罚款 40 元";
    if (owner === "you" && !crossed) this.pushLog(msg, layoutBad || marked ? "bad" : "info");
    return { ok: true, msg };
  }

  tryDemolish(owner: PlayerId, c: number, r: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    const index = this.state.pipes.findIndex((pipe) => pipe.owner === owner && pipe.c === c && pipe.r === r);
    if (index < 0) return this.fail(owner, "这里没有你的管子");
    this.state.pipes.splice(index, 1);
    if (this.state.warning && this.state.warning.c === c && this.state.warning.r === r && this.state.warning.owner === owner) {
      this.state.warning = null;
    }
    this.recomputeLeaks();
    return this.ok(owner, "拆掉了一格管子", "info", c);
  }

  tryRepair(owner: PlayerId, c: number, r: number): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    const pipe = this.pipeAt(c, r);
    if (!pipe || pipe.owner !== owner) return this.fail(owner, "这里没有你的管子");
    const warning = this.state.warning;
    const warned = !!warning && warning.owner === owner && warning.c === c && warning.r === r;
    const kind = this.state.leak[pipeKey(r, c)];
    if (!warned && !pipe.burst) {
      if (kind && kind !== "burst") return this.fail(owner, "这是铺设不合理，拆掉重铺才行");
      return this.fail(owner, "这段管子好好的");
    }
    if (this.state.repairs.some((job) => job.owner === owner && job.c === c && job.r === r)) {
      return this.fail(owner, "已经在抢修了");
    }
    const player = this.player(owner);
    if (player.cash < REPAIR_COST) return this.fail(owner, "钱不够抢修");
    this.paySpend(player, REPAIR_COST);
    if (warned) {
      this.state.warning = null;
      return this.ok(owner, "抢在破损前修好了", "good", c);
    }
    this.state.repairs.push({ c, r, owner, left: REPAIR_SECONDS });
    return this.ok(owner, "开始抢修", "info", c);
  }

  setSell(owner: PlayerId, side: SellSide, open: boolean): void {
    const player = this.player(owner);
    if (side === "left") player.sellLeft = open;
    else player.sellRight = open;
  }

  sellOre(owner: PlayerId): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    const player = this.player(owner);
    if (player.ore < 1) return this.fail(owner, "没有矿石可卖");
    const pieces = player.ore;
    const revenue = money(pieces * this.state.prices.ore);
    player.ore = 0;
    player.cash = money(player.cash + revenue);
    player.oreSold += pieces;
    player.oreRevenue = money(player.oreRevenue + revenue);
    player.brokeNoted = false;
    const home = this.homeCol(owner);
    return this.ok(owner, `牛百万收了 ${Math.round(pieces)} 件矿，${Math.round(revenue)} 元`, "good", home);
  }

  sellGas(owner: PlayerId): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    const player = this.player(owner);
    let volume = 0;
    for (const rig of this.state.rigs) {
      if (rig.owner !== owner || rig.kind !== "gas" || rig.stored <= 0) continue;
      volume += rig.stored;
      rig.stored = 0;
    }
    if (volume < 1) return this.fail(owner, "气罐是空的");
    const revenue = money(volume * this.state.prices.gas);
    player.cash = money(player.cash + revenue);
    player.gasSold += volume;
    player.gasRevenue = money(player.gasRevenue + revenue);
    player.brokeNoted = false;
    return this.ok(owner, `卖掉 ${Math.round(volume)} 方气，${Math.round(revenue)} 元`, "good", this.homeCol(owner));
  }

  tryEarlyFinish(owner: PlayerId): ActionResult {
    if (!this.canAct()) return { ok: false, msg: FAIL_PAUSED };
    if (owner !== "you") return { ok: false, msg: "" };
    if (!this.canEarlyFinish()) {
      return this.fail("you", "还不能收工：已发现的油要采完，库存也要卖光");
    }
    const player = this.player("you");
    player.cash = money(player.cash + EARLY_BONUS);
    player.bonus += EARLY_BONUS;
    this.pushLog(`提前收工，奖金 ${EARLY_BONUS} 元`, "good");
    this.endMatch("early");
    return { ok: true, msg: "收工了" };
  }

  oilFieldForWell(owner: PlayerId, col: number): Field | null {
    if (!this.state.flags[owner][col]) return null;
    for (let row = 0; row < UNDER_ROWS; row++) {
      const field = this.state.cellField[row]![col];
      if (!field || field.kind !== "oil" || field.remaining <= 0.05) continue;
      if (field.cells.some((cell) => this.state.revealed[owner][cell.r]![cell.c])) return field;
    }
    return null;
  }

  private step(dt: number): void {
    if (this.state.phase !== "play") return;
    if (this.state.time + dt > MATCH_SECONDS) dt = MATCH_SECONDS - this.state.time;
    if (dt <= 0) {
      this.endMatch();
      return;
    }
    this.state.time += dt;
    advancePrices(this.state.prices, this.rng, dt);
    this.tickExplorers(dt);
    this.tickBuilds(dt);
    this.flowOil(dt);
    this.flowSide(dt);
    this.tickCarts(dt);
    this.tickLeakFines(dt);
    this.tickBurst(dt);
    this.tickRepairs(dt);
    this.recomputeLeaks();
    tickAi(this, dt);
    if (!this.state.monthWarned && this.state.time >= (MONTH_COUNT - 1) * MONTH_SECONDS) {
      this.state.monthWarned = true;
      this.pushLog("第 6 月了，赶紧把库存卖掉", "bad");
    }
    if (this.state.time >= MATCH_SECONDS - 1e-4) this.endMatch();
  }

  private tickExplorers(dt: number): void {
    const still = [];
    for (const job of this.state.explorers) {
      job.left -= dt;
      if (job.left > 0) {
        still.push(job);
        continue;
      }
      this.finishExplore(job.owner, job.col);
    }
    this.state.explorers = still;
  }

  private finishExplore(owner: PlayerId, col: number): void {
    const cols: number[] = [];
    for (let c = col - EXPLORER_RADIUS; c <= col + EXPLORER_RADIUS; c++) {
      if (this.owns(owner, c)) cols.push(c);
    }
    let found = 0;
    for (const c of cols) {
      for (let row = 0; row < EXPLORER_DEPTH; row++) {
        const field = this.state.cellField[row]![c];
        if (field?.kind === "oil" && !this.rng.chance(EXPLORER_ACCURACY)) continue;
        this.state.revealed[owner][row]![c] = true;
        if (field?.kind === "oil") {
          this.state.flags[owner][c] = true;
          found++;
        }
      }
    }
    this.state.revealSerial++;
    if (owner === "you") {
      this.pushLog(found ? "勘探员举起了红旗" : "勘探员没有发现石油", found ? "good" : "info");
      this.spawnFloat(found ? "红旗" : "无油", col, found ? "good" : "info");
    }
  }

  private tickBuilds(dt: number): void {
    for (const well of this.state.wells) well.buildLeft = Math.max(0, well.buildLeft - dt);
    for (const rig of this.state.rigs) rig.buildLeft = Math.max(0, rig.buildLeft - dt);
  }

  private flowOil(dt: number): void {
    for (const pipe of this.state.pipes) pipe.flow = false;
    for (const well of this.state.wells) {
      if (well.buildLeft > 0) continue;
      const field = this.fieldById(well.fieldId);
      if (!field || field.remaining <= 0.05) {
        field && (field.remaining = 0);
        continue;
      }
      const amount = Math.min(field.remaining, WELL_RATE * dt);
      field.remaining -= amount;
      if (field.remaining < 0.05) field.remaining = 0;
      const tankCols = this.state.tanks.filter((tank) => tank.owner === well.owner).map((tank) => tank.col);
      const route = pathToAnyTank(this.state.pipes, well.owner, well.col, tankCols);
      if (!route) {
        this.overflow(this.player(well.owner), amount);
        continue;
      }
      let deliver = amount;
      const leaking = route.path.some((cell) => this.state.leak[pipeKey(cell.r, cell.c)]);
      if (leaking) {
        const lost = deliver * (1 - LEAK_DELIVERY);
        deliver *= LEAK_DELIVERY;
        this.player(well.owner).leakLost += lost;
      }
      for (const cell of route.path) {
        const pipe = this.pipeAt(cell.c, cell.r);
        if (pipe) pipe.flow = true;
      }
      this.storeCrude(well.owner, deliver);
    }
  }

  private storeCrude(owner: PlayerId, amount: number): void {
    let left = amount;
    const tanks = this.state.tanks
      .filter((tank) => tank.owner === owner)
      .sort((a, b) => TANK_CAPACITY - b.stored - (TANK_CAPACITY - a.stored));
    for (const tank of tanks) {
      if (left <= 0) break;
      const room = TANK_CAPACITY - tank.stored;
      const put = Math.min(room, left);
      tank.stored += put;
      left -= put;
    }
    if (left > 0.001) this.overflow(this.player(owner), left);
  }

  private overflow(player: Player, barrels: number): void {
    player.overflowBucket += barrels;
    while (player.overflowBucket >= OVERFLOW_BARRELS) {
      player.overflowBucket -= OVERFLOW_BARRELS;
      this.chargeFine(player, OVERFLOW_FINE, "原油溢流");
    }
  }

  private flowSide(dt: number): void {
    for (const rig of this.state.rigs) {
      if (rig.buildLeft > 0) continue;
      const field = this.fieldById(rig.fieldId);
      if (!field || field.remaining <= 0.05) {
        if (field) field.remaining = 0;
        continue;
      }
      if (rig.kind === "ore") {
        const amount = Math.min(field.remaining, ORE_RATE * dt);
        field.remaining -= amount;
        this.player(rig.owner).ore += amount;
      } else {
        const room = GAS_TANK_CAPACITY - rig.stored;
        if (room <= 0) continue;
        const amount = Math.min(field.remaining, room, GAS_RATE * dt);
        field.remaining -= amount;
        rig.stored += amount;
      }
      if (field.remaining < 0.05) field.remaining = 0;
    }
  }

  private tickCarts(dt: number): void {
    for (const cart of this.state.carts) {
      if (cart.phase === "idle") {
        const dest = this.chooseDest(cart);
        if (!dest) continue;
        const tank = this.fullestTank(cart.owner);
        if (!tank || tank.stored < 1) continue;
        const load = Math.min(CART_CAPACITY, tank.stored);
        tank.stored -= load;
        cart.cargo = load;
        cart.dest = dest;
        cart.phase = "go";
        cart.legLeft = CART_LEG_SECONDS;
        continue;
      }
      cart.legLeft -= dt;
      if (cart.legLeft > 0) continue;
      if (cart.phase === "go") {
        this.sellCargo(cart);
        cart.phase = "back";
        cart.legLeft = CART_LEG_SECONDS;
      } else {
        cart.phase = "idle";
        cart.dest = null;
        cart.legLeft = 0;
      }
    }
  }

  private sellCargo(cart: Cart): void {
    const player = this.player(cart.owner);
    const price = cart.dest === "left" ? this.state.prices.left : this.state.prices.right;
    const revenue = money(cart.cargo * price);
    player.cash = money(player.cash + revenue);
    player.oilSold += cart.cargo;
    player.oilRevenue = money(player.oilRevenue + revenue);
    player.brokeNoted = false;
    const col = cart.dest === "left" ? LEFT_DOOR_COL : RIGHT_DOOR_COL;
    this.spawnFloat(`+${Math.round(revenue)}`, col, "good");
    if (cart.owner === "you") {
      const side = cart.dest === "left" ? "左厂" : "右厂";
      this.pushLog(`${side}收了 ${Math.round(cart.cargo)} 桶，${price.toFixed(2)} 元`, "good");
    }
    cart.cargo = 0;
  }

  private chooseDest(cart: Cart): SellSide | null {
    const player = this.player(cart.owner);
    const left = player.sellLeft;
    const right = player.sellRight;
    if (!left && !right) return null;
    if (left && right) {
      if (this.state.prices.left > this.state.prices.right + 0.001) return "left";
      if (this.state.prices.right > this.state.prices.left + 0.001) return "right";
      const distLeft = Math.abs(cart.homeCol - LEFT_DOOR_COL);
      const distRight = Math.abs(RIGHT_DOOR_COL - cart.homeCol);
      return distLeft <= distRight ? "left" : "right";
    }
    return left ? "left" : "right";
  }

  private tickLeakFines(dt: number): void {
    for (const id of PLAYER_IDS) {
      const player = this.player(id);
      player.leakTimer += dt;
      if (player.leakTimer < LEAK_FINE_INTERVAL) continue;
      player.leakTimer -= LEAK_FINE_INTERVAL;
      if (player.leakLost < 0.05) {
        player.leakLost = 0;
        continue;
      }
      const fine = Math.round(LEAK_FINE_BASE + player.leakLost * LEAK_FINE_PER_BARREL);
      player.leakLost = 0;
      this.chargeFine(player, fine, "管道泄漏");
    }
  }

  private tickBurst(dt: number): void {
    const warning = this.state.warning;
    if (warning) {
      warning.left -= dt;
      if (warning.left <= 0) {
        const pipe = this.pipeAt(warning.c, warning.r);
        this.state.warning = null;
        if (pipe && pipe.owner === warning.owner && !pipe.burst) {
          pipe.burst = true;
          this.recomputeLeaks();
          this.chargeFine(this.player(pipe.owner), BURST_FINE, "管道破损");
          if (pipe.owner === "you") this.pushLog("管子裂了，快抢修", "bad");
          else this.pushLog(`${this.player(pipe.owner).name}的管子裂了`, "info");
        }
      }
    }
    if (this.state.time < this.state.nextBurstAt || this.state.warning) return;
    this.state.nextBurstAt += BURST_INTERVAL;
    if (!this.rng.chance(BURST_CHANCE)) return;
    const candidates = this.flowingPipes();
    if (candidates.length === 0) return;
    const pipe = this.rng.pick(candidates);
    this.state.warning = { c: pipe.c, r: pipe.r, owner: pipe.owner, left: BURST_WARNING_SECONDS };
    if (pipe.owner === "you") this.pushLog("有截管子在响，快去抢修", "bad");
  }

  private flowingPipes(): Pipe[] {
    const found: Pipe[] = [];
    const seen = new Set<string>();
    for (const well of this.state.wells) {
      if (well.buildLeft > 0) continue;
      const tankCols = this.state.tanks.filter((tank) => tank.owner === well.owner).map((tank) => tank.col);
      const route = pathToAnyTank(this.state.pipes, well.owner, well.col, tankCols);
      if (!route) continue;
      for (const cell of route.path) {
        const key = pipeKey(cell.r, cell.c);
        if (seen.has(key)) continue;
        const pipe = this.pipeAt(cell.c, cell.r);
        if (!pipe || pipe.burst) continue;
        seen.add(key);
        found.push(pipe);
      }
    }
    return found;
  }

  private tickRepairs(dt: number): void {
    const still = [];
    for (const job of this.state.repairs) {
      job.left -= dt;
      if (job.left > 0) {
        still.push(job);
        continue;
      }
      const pipe = this.pipeAt(job.c, job.r);
      if (pipe && pipe.owner === job.owner) pipe.burst = false;
      if (job.owner === "you") this.pushLog("抢修完成", "good");
    }
    this.state.repairs = still;
  }

  private recomputeLeaks(): void {
    this.state.leak = analyzeLeaks(
      this.state.pipes,
      this.state.wells.map((well) => ({ owner: well.owner, col: well.col })),
      this.state.tanks.map((tank) => ({ owner: tank.owner, col: tank.col })),
    );
  }

  private endMatch(reason: "time" | "early" = "time"): void {
    if (this.state.phase === "ended") return;
    for (const id of PLAYER_IDS) {
      const player = this.player(id);
      let oil = 0;
      for (const tank of this.state.tanks) {
        if (tank.owner !== id) continue;
        oil += tank.stored;
        tank.stored = 0;
      }
      for (const cart of this.state.carts) {
        if (cart.owner !== id) continue;
        oil += cart.cargo;
        cart.cargo = 0;
        cart.phase = "idle";
      }
      player.expiredOil = oil;
      player.expiredOre = player.ore;
      player.ore = 0;
      let gas = 0;
      for (const rig of this.state.rigs) {
        if (rig.owner !== id || rig.kind !== "gas") continue;
        gas += rig.stored;
        rig.stored = 0;
      }
      player.expiredGas = gas;
    }
    this.state.time = MATCH_SECONDS;
    this.state.phase = "ended";
    this.state.paused = true;
    if (reason === "time") this.pushLog("时间到。没卖掉的库存作废了", "bad");
  }

  private canEarlyFinish(): boolean {
    const discovered = new Set<number>();
    for (let col = 0; col < 40; col++) {
      if (!this.state.flags.you[col]) continue;
      for (let row = 0; row < UNDER_ROWS; row++) {
        const field = this.state.cellField[row]![col];
        if (field?.kind === "oil" && this.state.revealed.you[row]![col]) discovered.add(field.id);
      }
    }
    if (discovered.size === 0) return false;
    for (const id of discovered) {
      const field = this.fieldById(id);
      if (field && field.remaining > 0.5) return false;
    }
    if (crudeStored(this.state, "you") > 0.5) return false;
    if (this.player("you").ore > 0.5) return false;
    if (gasStored(this.state, "you") > 0.5) return false;
    return true;
  }

  private detectorCells(owner: PlayerId, col: number, row: number): CellPos[] {
    const cells: CellPos[] = [];
    const half = Math.floor(DETECTOR_SIZE / 2);
    for (let dr = -half; dr <= half; dr++) {
      for (let dc = -half; dc <= half; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= UNDER_ROWS || !this.owns(owner, c)) continue;
        cells.push({ c, r });
      }
    }
    return cells;
  }

  private sideField(owner: PlayerId, col: number, kind: "ore" | "gas"): Field | null {
    for (let row = 0; row < UNDER_ROWS; row++) {
      const field = this.state.cellField[row]![col];
      if (!field || field.kind !== kind || field.remaining <= 0.05) continue;
      if (!this.state.revealed[owner][row]![col]) continue;
      if (this.state.rigs.some((rig) => rig.fieldId === field.id)) continue;
      return field;
    }
    return null;
  }

  private fullestTank(owner: PlayerId): Tank | null {
    let best: Tank | null = null;
    for (const tank of this.state.tanks) {
      if (tank.owner !== owner) continue;
      if (!best || tank.stored > best.stored) best = tank;
    }
    return best;
  }

  private score(id: PlayerId): ScoreRow {
    const player = this.player(id);
    const profit = money(player.cash - STARTING_CASH);
    return {
      id,
      name: player.name,
      rank: 0,
      cash: player.cash,
      profit,
      oilSold: player.oilSold,
      oilRevenue: player.oilRevenue,
      otherRevenue: money(player.oreRevenue + player.gasRevenue),
      spent: player.spent,
      fines: player.fines,
      bonus: player.bonus,
      expiredOil: player.expiredOil,
      expiredOre: player.expiredOre,
      expiredGas: player.expiredGas,
      avgPrice: player.oilSold > 0.5 ? player.oilRevenue / player.oilSold : 0,
      storedOil: crudeStored(this.state, id),
    };
  }

  private chargeFine(player: Player, amount: number, reason: string): void {
    const amt = Math.max(0, Math.round(amount));
    if (amt <= 0) return;
    const paid = Math.min(player.cash, amt);
    player.cash = money(player.cash - paid);
    player.fines = money(player.fines + paid);
    if (paid > 0) {
      if (player.id === "you") this.pushLog(`${reason}，罚款 ${paid} 元`, "bad");
      this.spawnFloat(`-${paid}`, this.homeCol(player.id), "bad");
      return;
    }
    if (!player.brokeNoted && player.id === "you") {
      player.brokeNoted = true;
      this.pushLog("现金已经见底", "bad");
    }
  }

  private paySpend(player: Player, amount: number): void {
    player.cash = money(player.cash - amount);
    player.spent = money(player.spent + amount);
  }

  private owns(owner: PlayerId, col: number): boolean {
    const index = plotIndexOf(col);
    if (index < 0) return false;
    return this.state.plots[index]?.owner === owner;
  }

  private groundFree(col: number): boolean {
    return (
      !this.state.wells.some((well) => well.col === col) &&
      !this.state.tanks.some((tank) => tank.col === col) &&
      !this.state.carts.some((cart) => cart.homeCol === col) &&
      !this.state.rigs.some((rig) => rig.col === col) &&
      !this.state.explorers.some((job) => job.col === col)
    );
  }

  private pipeAt(c: number, r: number): Pipe | undefined {
    return this.state.pipes.find((pipe) => pipe.c === c && pipe.r === r);
  }

  private fieldById(id: number): Field | undefined {
    return this.state.fields.find((field) => field.id === id);
  }

  private player(id: PlayerId): Player {
    return this.state.players[id];
  }

  private homeCol(id: PlayerId): number {
    const plot = this.state.plots.find((item) => item.owner === id);
    return plot ? plot.col0 + 2 : 0;
  }

  private canAct(): boolean {
    return this.state.phase === "play" && !this.state.paused;
  }

  private nid(): number {
    this.serial += 1;
    return this.serial;
  }

  private fail(owner: PlayerId, msg: string): ActionResult {
    if (owner === "you") this.pushLog(msg, "bad");
    return { ok: false, msg };
  }

  private ok(owner: PlayerId, msg: string, tone: "info" | "good" | "bad", _col: number): ActionResult {
    if (owner === "you") this.pushLog(msg, tone);
    return { ok: true, msg };
  }

  private pushLog(text: string, tone: "info" | "good" | "bad"): void {
    this.state.logs.push({ t: this.state.time, text, tone });
    if (this.state.logs.length > 40) this.state.logs.shift();
  }

  private spawnFloat(text: string, col: number, tone: "info" | "good" | "bad"): void {
    if (!text) return;
    this.floats.push({ id: this.nid(), text, col, tone });
    if (this.floats.length > 8) this.floats.shift();
  }
}
