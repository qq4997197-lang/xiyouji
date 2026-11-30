import type { AiId, LandTier, PlayerId, Speed } from "./config";

export type Tone = "info" | "good" | "bad";
export type Regime = "up" | "flat" | "down";
export type ResourceKind = "oil" | "ore" | "gas";
export type LeakKind = "uturn" | "span" | "detour" | "burst";
export type SellSide = "left" | "right";
export type CartPhase = "idle" | "go" | "back";

export interface CellPos {
  c: number;
  r: number;
}

export interface Plot {
  index: number;
  tier: LandTier;
  owner: PlayerId;
  pricePaid: number;
  col0: number;
}

export interface Field {
  id: number;
  plot: number;
  kind: ResourceKind;
  cells: CellPos[];
  remaining: number;
  initial: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  cash: number;
  spent: number;
  fines: number;
  oilSold: number;
  oilRevenue: number;
  oreSold: number;
  oreRevenue: number;
  gasSold: number;
  gasRevenue: number;
  ore: number;
  bonus: number;
  sellLeft: boolean;
  sellRight: boolean;
  overflowBucket: number;
  leakTimer: number;
  leakLost: number;
  expiredOil: number;
  expiredOre: number;
  expiredGas: number;
  brokeNoted: boolean;
}

export interface Explorer {
  id: number;
  owner: PlayerId;
  col: number;
  left: number;
}

export interface Well {
  id: number;
  owner: PlayerId;
  col: number;
  fieldId: number;
  buildLeft: number;
}

export interface Tank {
  id: number;
  owner: PlayerId;
  col: number;
  stored: number;
}

export interface Cart {
  id: number;
  owner: PlayerId;
  homeCol: number;
  phase: CartPhase;
  dest: SellSide | null;
  cargo: number;
  legLeft: number;
}

export interface Rig {
  id: number;
  owner: PlayerId;
  col: number;
  fieldId: number;
  kind: "ore" | "gas";
  stored: number;
  buildLeft: number;
}

export interface Pipe {
  c: number;
  r: number;
  owner: PlayerId;
  uturn: boolean;
  burst: boolean;
  flow: boolean;
}

export interface RepairJob {
  c: number;
  r: number;
  owner: PlayerId;
  left: number;
}

export interface BurstWarning {
  c: number;
  r: number;
  owner: PlayerId;
  left: number;
}

export interface PriceState {
  left: number;
  right: number;
  leftDir: -1 | 0 | 1;
  rightDir: -1 | 0 | 1;
  leftRegime: Regime;
  rightRegime: Regime;
  ore: number;
  gas: number;
  oilTimer: number;
  regimeTimer: number;
  oreTimer: number;
  gasTimer: number;
}

export interface AiMemory {
  nextThink: number;
  exploreTries: number[];
  detectorsUsed: number;
  fixAt: number | null;
}

export interface LogLine {
  t: number;
  text: string;
  tone: Tone;
}

export interface FloatText {
  id: number;
  text: string;
  col: number;
  tone: Tone;
}

export interface MatchState {
  seed: number;
  time: number;
  speed: Speed;
  paused: boolean;
  phase: "play" | "ended";
  plots: Plot[];
  fields: Field[];
  /** Underground [row][col]. */
  cellField: (Field | null)[][];
  revealed: Record<PlayerId, boolean[][]>;
  flags: Record<PlayerId, boolean[]>;
  players: Record<PlayerId, Player>;
  explorers: Explorer[];
  wells: Well[];
  tanks: Tank[];
  carts: Cart[];
  rigs: Rig[];
  pipes: Pipe[];
  repairs: RepairJob[];
  warning: BurstWarning | null;
  nextBurstAt: number;
  /** Leak reason for pipe key `r:c`. Rebuilt after geometry changes. */
  leak: Record<string, LeakKind>;
  prices: PriceState;
  logs: LogLine[];
  ai: Record<AiId, AiMemory>;
  revealSerial: number;
  monthWarned: boolean;
}

export interface ActionResult {
  ok: boolean;
  msg: string;
}

export interface ScoreRow {
  id: PlayerId;
  name: string;
  rank: number;
  cash: number;
  profit: number;
  oilSold: number;
  oilRevenue: number;
  otherRevenue: number;
  spent: number;
  fines: number;
  bonus: number;
  expiredOil: number;
  expiredOre: number;
  expiredGas: number;
  avgPrice: number;
  storedOil: number;
}

export interface Summary {
  seed: number;
  rows: ScoreRow[];
  you: ScoreRow;
}
