import { MAP_COLS, PAD_COLS, PIPE_ROWS, PIPE_TOUCH_R, UNDER_ROWS } from "../config";

export const GAME_W = 405;
export const GAME_H = 720;
export const CELL = 40;

export const TOP_H = 70;
export const FIELD_Y = 70;
export const FIELD_H = 436;
export const BOTTOM_Y = 506;

/** Sky and the cart road sit above the grass. Pipes are the soil rows directly under it. */
export const ROAD_ROW = 0;
export const GROUND_ROW = 1;
export const PIPE_TOUCH_VIS = GROUND_ROW + 1;
export const UNDER_VIS0 = PIPE_TOUCH_VIS + PIPE_ROWS;
export const VIS_ROWS = UNDER_VIS0 + UNDER_ROWS;

/** Touch row (the one wells and tanks connect to) is the soil row under the grass. */
export function pipeVisualRow(pipeR: number): number {
  return PIPE_TOUCH_VIS + (PIPE_TOUCH_R - pipeR);
}

export function isPipeVis(vr: number): boolean {
  return vr >= PIPE_TOUCH_VIS && vr < UNDER_VIS0;
}

export function pipeRFromVis(vr: number): number {
  return PIPE_TOUCH_R - (vr - PIPE_TOUCH_VIS);
}

export const WORLD_W = (MAP_COLS + PAD_COLS * 2) * CELL;
export const WORLD_H = VIS_ROWS * CELL;

export function colLeft(col: number): number {
  return (col + PAD_COLS) * CELL;
}

export function colCenter(col: number): number {
  return colLeft(col) + CELL / 2;
}

export function rowTop(visRow: number): number {
  return visRow * CELL;
}

export function rowCenter(visRow: number): number {
  return rowTop(visRow) + CELL / 2;
}
