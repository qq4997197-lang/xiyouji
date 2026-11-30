import { CART_LEG_SECONDS, LEFT_DOOR_COL, MONTH_COUNT, MONTH_SECONDS, RIGHT_DOOR_COL, TANK_CAPACITY } from "./config";
import type { PlayerId } from "./config";
import type { Cart, MatchState } from "./types";

export function monthIndex(time: number): number {
  if (time >= MONTH_COUNT * MONTH_SECONDS) return MONTH_COUNT - 1;
  return Math.min(MONTH_COUNT - 1, Math.floor(Math.max(0, time) / MONTH_SECONDS));
}

export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds - 1e-6));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function crudeStored(state: MatchState, id: PlayerId): number {
  let total = 0;
  for (const tank of state.tanks) if (tank.owner === id) total += tank.stored;
  for (const cart of state.carts) if (cart.owner === id) total += cart.cargo;
  return total;
}

export function gasStored(state: MatchState, id: PlayerId): number {
  let total = 0;
  for (const rig of state.rigs) if (rig.owner === id && rig.kind === "gas") total += rig.stored;
  return total;
}

export function fullestTankRatio(state: MatchState, id: PlayerId): number {
  let ratio = 0;
  for (const tank of state.tanks) {
    if (tank.owner !== id) continue;
    ratio = Math.max(ratio, tank.stored / TANK_CAPACITY);
  }
  return ratio;
}

export function profitOf(cash: number, starting: number): number {
  return cash - starting;
}

export function cartVisualCol(cart: Cart): number {
  if (cart.phase === "idle" || !cart.dest) return cart.homeCol;
  const dest = cart.dest === "left" ? LEFT_DOOR_COL : RIGHT_DOOR_COL;
  const t = Math.max(0, Math.min(1, 1 - cart.legLeft / CART_LEG_SECONDS));
  if (cart.phase === "go") return cart.homeCol + (dest - cart.homeCol) * t;
  return dest + (cart.homeCol - dest) * t;
}
