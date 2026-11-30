/**
 * All match rules and economy numbers live in this file.
 *
 * The design sheet supplied with this prototype distinguishes:
 * - 对齐: a figure taken from that sheet's public-guide notes (not re-verified here,
 *   and not claimed as an official data table from the original game).
 * - 补全: a fill-in chosen so one newbie match can be played. Not official data.
 *
 * Tune the match from here. UI copy should not hard-code a second set of prices.
 */

export const PLAYER_IDS = ["you", "tiezhu", "shufen", "fugui"] as const;
export type PlayerId = (typeof PLAYER_IDS)[number];

export const AI_IDS = ["tiezhu", "shufen", "fugui"] as const;
export type AiId = (typeof AI_IDS)[number];

export const PLAYER_NAME: Record<PlayerId, string> = {
  you: "你",
  tiezhu: "铁柱",
  shufen: "淑芬",
  fugui: "富贵",
};

/** 补全. Side-view field: 8 plots × 5 columns. */
export const PLOT_COUNT = 8;
export const PLOT_COLS = 5;
export const MAP_COLS = PLOT_COUNT * PLOT_COLS;

/** 补全. Pipe lattice sits above the ground. Row 2 touches wells and tanks. */
export const PIPE_ROWS = 3;
export const PIPE_TOUCH_R = PIPE_ROWS - 1;

/** 补全. Underground cross-section. */
export const UNDER_ROWS = 10;

/** 补全. Columns reserved at each end for the two factories and the public road. */
export const PAD_COLS = 4;
export const LEFT_DOOR_COL = -1;
export const RIGHT_DOOR_COL = MAP_COLS;

export const LEFT_FACTORY_NAME = "红旗炼油厂";
export const RIGHT_FACTORY_NAME = "建设炼油厂";
export const MERCHANT_NAME = "牛百万";

// --- Match clock (8 real minutes wrapped as 6 game months). 补全 durations. ---
export const MATCH_SECONDS = 480;
export const MONTH_SECONDS = 80;
export const MONTH_COUNT = 6;
export const SPEEDS = [1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];

// --- Capital and newbie land. ---
/** 补全. Same purse for the player and each AI. */
export const STARTING_CASH = 2500;
/**
 * 补全. Newbie match skips the auction.
 * The human is handed 2 mid plots at the guide price below.
 */
export const NEWBIE_PLOT_COUNT = 2;
export const LAND_PRICE = { poor: 350, mid: 500, rich: 800 } as const;
export type LandTier = keyof typeof LAND_PRICE;

/** 补全. Fixed tier mix so a rich strike cannot decide the match by itself. */
export const TIER_MIX: Record<LandTier, number> = { poor: 2, mid: 4, rich: 2 };

/** 补全. Total oil in one plot, barrels. */
export const TIER_OIL: Record<LandTier, readonly [number, number]> = {
  poor: [800, 1500],
  mid: [1800, 2800],
  rich: [3000, 4200],
};

/** 补全. One reservoir's size. A plot is split so every reservoir stays inside this band. */
export const FIELD_OIL: readonly [number, number] = [600, 1600];

/** 补全. Side resources. Rates below are "about", then forced onto the map so the loop is reachable. */
export const ORE_CHANCE = 0.35;
export const GAS_CHANCE = 0.25;
export const ORE_AMOUNT: readonly [number, number] = [20, 70];
export const GAS_AMOUNT: readonly [number, number] = [250, 500];

// --- Buildings and wages. All 补全 unless noted. ---
export const EXPLORER_COST = 60;
export const EXPLORER_SECONDS = 8;
export const EXPLORER_RADIUS = 1;
export const EXPLORER_DEPTH = 4;
/** Chance an oil cell inside the window is actually reported. */
export const EXPLORER_ACCURACY = 0.8;
export const MAX_EXPLORERS = 3;

export const DETECTOR_COST = 120;
export const DETECTOR_SIZE = 3;

export const WELL_COST = 180;
export const WELL_BUILD_SECONDS = 3;
export const WELL_RATE = 3;

export const PIPE_COST = 10;

export const TANK_COST = 140;
export const TANK_CAPACITY = 600;
export const MAX_TANKS = 3;

export const CART_COST = 100;
export const CART_CAPACITY = 80;
/** Full round trip. Each leg is half of this. */
export const CART_ROUND_TRIP = 8;
export const CART_LEG_SECONDS = CART_ROUND_TRIP / 2;
/** 补全 cap so the road stays readable. Not in the design sheet. */
export const MAX_CARTS = 4;

export const ORE_RIG_COST = 80;
export const ORE_RATE = 0.8;
export const GAS_WELL_COST = 160;
export const GAS_RATE = 1;
export const GAS_TANK_CAPACITY = 200;
/** 补全. The sheet only times the pumpjack; rigs use a short raise so they are not instant. */
export const SIDE_BUILD_SECONDS = 2;

export const REPAIR_COST = 40;
export const REPAIR_SECONDS = 2;

/**
 * 补全 example of a first producing line:
 * explorer + pumpjack + about 8 pipe cells + tank + ox cart.
 */
export const FIRST_LINE_PIPE_CELLS = 8;
export const FIRST_LINE_COST =
  EXPLORER_COST + WELL_COST + FIRST_LINE_PIPE_CELLS * PIPE_COST + TANK_COST + CART_COST;

/** 补全. Early finish: every discovered oil field is dry and crude, ore, and gas stocks are empty. */
export const EARLY_BONUS = 400;

// --- What counts as an unreasonable pipe. 补全, made deterministic. ---
/** Straight run longer than this, with no bend or branch, leaks in the middle. */
export const PIPE_SPAN_LIMIT = 6;
/** Path length above this multiple of Manhattan distance leaks on the extra cells. */
export const PIPE_DETOUR_FACTOR = 1.8;
/** Delivery through a path that touches any leak cell. The rest disappears. */
export const LEAK_DELIVERY = 0.5;
export const LEAK_FINE_INTERVAL = 8;
export const LEAK_FINE_BASE = 30;
export const LEAK_FINE_PER_BARREL = 0.2;
/** 补全. Crossing a drag into land you do not own is rejected and fined once per drag. */
export const ILLEGAL_LAND_FINE = 40;

export const OVERFLOW_BARRELS = 50;
export const OVERFLOW_FINE = 20;

/** 补全 random burst. Expected about two or three times a match. */
export const BURST_GRACE_SECONDS = 90;
export const BURST_INTERVAL = 70;
export const BURST_CHANCE = 0.4;
export const BURST_WARNING_SECONDS = 3;
export const BURST_FINE = 60;

// --- Prices. The 0.20–1.50 band is 对齐 with the design sheet's guide note. The rest is 补全. ---
export const OIL_PRICE_MIN = 0.2;
export const OIL_PRICE_MAX = 1.5;
export const OIL_PRICE_TICK = 8;
export const OIL_REGIME_SECONDS = 64;
export const OIL_START_LEFT = 0.75;
export const OIL_START_RIGHT = 0.85;
export const OIL_START_JITTER = 0.1;
/** Soft target for (left + right), so the two gates do not sit high together. */
export const OIL_SUM_TARGET = 1.75;

export const ORE_PRICE_MIN = 8;
export const ORE_PRICE_MAX = 12;
export const ORE_PRICE_TICK = 30;

export const GAS_PRICE_MIN = 0.4;
export const GAS_PRICE_MAX = 0.9;
export const GAS_PRICE_TICK = 20;

export const SIM_STEP = 0.1;

/**
 * 补全 personalities. They share the player's price list and build costs.
 * 铁柱 expands and sells through the middle of the range, and his first pipes leak until he patches them.
 * 淑芬 builds a short clean network and sells into strength, then clears in month 6.
 * 富贵 sinks a well or two, prefers ore and gas, and waits for a very high quote — he can run out of time.
 */
export const AI = {
  tiezhu: {
    think: 1.05,
    sellAt: 0.5,
    clearAt: 400,
    clearPrice: 0.45,
    maxWells: 3,
    maxTanks: 2,
    maxCarts: 2,
    tankPressure: 0.85,
    pressurePrice: 0.55,
    messy: true,
    fixDelay: 16,
    repairBurst: 0.35,
    detectors: 0,
    side: false,
  },
  shufen: {
    think: 1.75,
    sellAt: 1.02,
    clearAt: 400,
    clearPrice: 0.2,
    maxWells: 2,
    maxTanks: 2,
    maxCarts: 2,
    tankPressure: 0.8,
    pressurePrice: 0.85,
    messy: false,
    fixDelay: 0,
    repairBurst: 1,
    detectors: 1,
    side: false,
  },
  fugui: {
    think: 2.4,
    sellAt: 1.28,
    clearAt: 456,
    clearPrice: 0.2,
    maxWells: 1,
    maxTanks: 2,
    maxCarts: 1,
    tankPressure: 0.9,
    pressurePrice: 1.05,
    messy: false,
    fixDelay: 0,
    repairBurst: 1,
    detectors: 2,
    side: true,
  },
} as const;
