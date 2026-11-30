import {
  GAS_PRICE_MAX,
  GAS_PRICE_MIN,
  GAS_PRICE_TICK,
  OIL_PRICE_MAX,
  OIL_PRICE_MIN,
  OIL_PRICE_TICK,
  OIL_REGIME_SECONDS,
  OIL_START_JITTER,
  OIL_START_LEFT,
  OIL_START_RIGHT,
  OIL_SUM_TARGET,
  ORE_PRICE_MAX,
  ORE_PRICE_MIN,
  ORE_PRICE_TICK,
} from "./config";
import type { Rng } from "./rng";
import type { PriceState, Regime } from "./types";

/** Two factory quotes, plus the ore buyer and the gas buyer. All fill-in motion inside the locked bands. */
export function createPrices(rng: Rng): PriceState {
  let left = snapOil(OIL_START_LEFT + rng.range(-OIL_START_JITTER, OIL_START_JITTER));
  let right = snapOil(OIL_START_RIGHT + rng.range(-OIL_START_JITTER, OIL_START_JITTER));
  if (Math.abs(left - right) < 0.001) right = snapOil(right + 0.05);
  return {
    left,
    right,
    leftDir: 0,
    rightDir: 0,
    leftRegime: "flat",
    rightRegime: "flat",
    ore: rng.int(ORE_PRICE_MIN, ORE_PRICE_MAX),
    gas: snapGas(rng.range(0.55, 0.75)),
    oilTimer: 0,
    regimeTimer: 0,
    oreTimer: 0,
    gasTimer: 0,
  };
}

export function advancePrices(prices: PriceState, rng: Rng, dt: number): void {
  prices.oilTimer += dt;
  prices.regimeTimer += dt;
  prices.oreTimer += dt;
  prices.gasTimer += dt;

  if (prices.regimeTimer >= OIL_REGIME_SECONDS) {
    prices.regimeTimer -= OIL_REGIME_SECONDS;
    prices.leftRegime = pickRegime(rng);
    if (prices.leftRegime === "up" && rng.chance(0.5)) prices.rightRegime = "down";
    else if (prices.leftRegime === "down" && rng.chance(0.5)) prices.rightRegime = "up";
    else prices.rightRegime = pickRegime(rng);
  }

  if (prices.oilTimer >= OIL_PRICE_TICK) {
    prices.oilTimer -= OIL_PRICE_TICK;
    const nextLeft = stepOil(prices.left, prices.leftRegime, rng);
    const nextRight = stepOil(prices.right, prices.rightRegime, rng);
    prices.leftDir = dirOf(prices.left, nextLeft);
    prices.rightDir = dirOf(prices.right, nextRight);
    prices.left = nextLeft;
    prices.right = nextRight;
    couple(prices, rng);
  }

  if (prices.oreTimer >= ORE_PRICE_TICK) {
    prices.oreTimer -= ORE_PRICE_TICK;
    const step = rng.pick([-1, 0, 1]);
    prices.ore = clamp(prices.ore + step, ORE_PRICE_MIN, ORE_PRICE_MAX);
  }

  if (prices.gasTimer >= GAS_PRICE_TICK) {
    prices.gasTimer -= GAS_PRICE_TICK;
    prices.gas = snapGas(prices.gas + rng.pick([-0.05, 0, 0.05, 0.05]));
  }
}

function stepOil(price: number, regime: Regime, rng: Rng): number {
  const roll = rng.float();
  let mag = 0;
  if (roll < 0.12) mag = 0;
  else if (roll < 0.4) mag = 0.05;
  else if (roll < 0.78) mag = 0.1;
  else mag = 0.15;
  if (mag === 0) return price;

  let up = 1;
  let down = 1;
  let flat = 0.8;
  if (regime === "up") up += 6;
  if (regime === "down") down += 6;
  if (regime === "flat") flat += 3;
  if (price >= 1.35) down += 4;
  if (price <= 0.4) up += 4;

  const total = up + down + flat;
  const pick = rng.float() * total;
  let signed = 0;
  if (pick < up) signed = mag;
  else if (pick < up + down) signed = -mag;
  return snapOil(price + signed);
}

/** Pull the pair toward a middling sum so one gate being dear usually means the other is not. */
function couple(prices: PriceState, rng: Rng): void {
  if (!rng.chance(0.55)) return;
  const sum = prices.left + prices.right;
  if (sum > OIL_SUM_TARGET + 0.08) {
    if (prices.left >= prices.right) {
      const next = snapOil(prices.left - 0.05);
      prices.leftDir = dirOf(prices.left, next);
      prices.left = next;
    } else {
      const next = snapOil(prices.right - 0.05);
      prices.rightDir = dirOf(prices.right, next);
      prices.right = next;
    }
  } else if (sum < OIL_SUM_TARGET - 0.08) {
    if (prices.left <= prices.right) {
      const next = snapOil(prices.left + 0.05);
      prices.leftDir = dirOf(prices.left, next);
      prices.left = next;
    } else {
      const next = snapOil(prices.right + 0.05);
      prices.rightDir = dirOf(prices.right, next);
      prices.right = next;
    }
  }
}

function pickRegime(rng: Rng): Regime {
  return rng.pick<Regime>(["up", "flat", "down"]);
}

function dirOf(prev: number, next: number): -1 | 0 | 1 {
  if (next > prev + 0.001) return 1;
  if (next < prev - 0.001) return -1;
  return 0;
}

export function snapOil(value: number): number {
  return clamp(Math.round(value * 20) / 20, OIL_PRICE_MIN, OIL_PRICE_MAX);
}

function snapGas(value: number): number {
  return clamp(Math.round(value * 20) / 20, GAS_PRICE_MIN, GAS_PRICE_MAX);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
