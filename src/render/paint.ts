import Phaser from "phaser";
import { GAME_H, GAME_W } from "./layout";

/** Original painted marks. Shapes are built here, not traced from the reference posters. */

export function hexagon(g: Phaser.GameObjects.Graphics, cx: number, cy: number, radius: number): void {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
}

export function drawPosterFrame(scene: Phaser.Scene): void {
  const g = scene.add.graphics().setDepth(80);
  g.fillStyle(0x6b4630);
  g.fillRect(0, 0, GAME_W, 7);
  g.fillRect(0, GAME_H - 7, GAME_W, 7);
  g.fillRect(0, 0, 7, GAME_H);
  g.fillRect(GAME_W - 7, 0, 7, GAME_H);
  g.lineStyle(2, 0xf4e7c8, 0.9);
  g.strokeRect(5, 5, GAME_W - 10, GAME_H - 10);
  g.lineStyle(2, 0xc4553a, 0.55);
  for (let x = 14; x < GAME_W - 10; x += 8) {
    g.lineBetween(x, 1, x + 3, 6);
    g.lineBetween(x, GAME_H - 6, x + 3, GAME_H - 1);
  }
}

export function drawBanner(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  g.fillStyle(0xb24532);
  g.fillRoundedRect(x, y, w, h, 4);
  g.fillStyle(0xf2d48a, 0.95);
  const stripes = 7;
  const stripeW = w / (stripes * 2);
  for (let i = 0; i < stripes; i++) {
    g.fillRect(x + 8 + i * stripeW * 2, y + 4, stripeW * 0.7, h - 8);
  }
  g.lineStyle(2, 0x6b2e22);
  g.strokeRoundedRect(x, y, w, h, 4);
}

export function drawSunburst(g: Phaser.GameObjects.Graphics, cx: number, cy: number, radius: number): void {
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = a0 + Math.PI / 16;
    g.fillStyle(i % 2 === 0 ? 0xe7b15a : 0xf0d7a0, 0.55);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius * 0.55);
    g.lineTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius * 0.55);
    g.closePath();
    g.fillPath();
  }
}

export function drawHills(g: Phaser.GameObjects.Graphics, y: number, width: number): void {
  g.fillStyle(0xb7b48a);
  g.fillEllipse(width * 0.22, y, width * 0.55, 36);
  g.fillStyle(0x9aa37a);
  g.fillEllipse(width * 0.55, y + 4, width * 0.7, 32);
  g.fillStyle(0x8d936c);
  g.fillEllipse(width * 0.82, y + 2, width * 0.5, 28);
}

export function drawSoilCell(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, seed: number): void {
  const base = seed % 2 === 0 ? 0x7a4e36 : 0x6e4430;
  g.fillStyle(base);
  g.fillRect(x, y, w, h);
  g.fillStyle(0x8d5c3e, 0.28);
  g.fillTriangle(x + 2, y + h - 2, x + w * 0.6, y + 8, x + w - 2, y + h - 2);
}

export function drawGrass(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
  g.fillStyle(0x6f8a45);
  g.fillRect(x, y, w, 12);
  g.fillStyle(0x8ea35a);
  g.fillTriangle(x + 4, y + 8, x + 8, y, x + 12, y + 8);
  g.fillTriangle(x + 16, y + 9, x + 22, y + 1, x + 28, y + 9);
  g.fillStyle(0x8a5a32);
  g.fillRect(x, y + 12, w, 6);
}

export function drawOilPocket(g: Phaser.GameObjects.Graphics, cx: number, cy: number, ratio: number): void {
  const radius = 8 + 8 * Math.max(0.2, Math.min(1, ratio));
  g.fillStyle(0x3a3228);
  hexagon(g, cx, cy, radius);
  g.fillPath();
  g.lineStyle(2, 0x241c16);
  hexagon(g, cx, cy, radius);
  g.strokePath();
  if (ratio > 0.08) {
    g.fillStyle(0xd5e2e4, 0.9);
    g.fillCircle(cx, cy + 1, Math.max(2, radius * 0.28));
    g.fillStyle(0x2a241c, 0.35);
    g.fillCircle(cx - 2, cy + 2, 1.5);
  }
}

export function drawPumpjack(g: Phaser.GameObjects.Graphics, x: number, groundY: number, phase: number, active: boolean): void {
  const rock = active ? Math.sin(phase) * 0.4 : 0.2;
  g.fillStyle(0x6b4428);
  g.fillRect(x - 18, groundY - 6, 36, 6);
  g.fillStyle(0x8a5a32);
  g.fillTriangle(x - 16, groundY - 5, x - 6, groundY - 5, x, groundY - 34);
  g.fillTriangle(x + 16, groundY - 5, x + 6, groundY - 5, x, groundY - 34);
  g.fillStyle(0x5c3a24);
  g.fillRect(x - 3, groundY - 32, 6, 28);
  const pivotY = groundY - 34;
  const fx = x + Math.cos(rock) * 18;
  const fy = pivotY + Math.sin(rock) * 7;
  const bx = x - Math.cos(rock) * 16;
  const by = pivotY - Math.sin(rock) * 6;
  g.lineStyle(5, 0x2c2824);
  g.lineBetween(bx, by, fx, fy);
  g.fillStyle(0x1e1a16);
  g.fillTriangle(fx - 3, fy - 2, fx + 8, fy + 1, fx + 1, fy + 16);
  g.lineStyle(3, 0x3a3228);
  g.lineBetween(fx + 1, fy + 6, x + 2, groundY - 5);
  const wx = bx;
  const wy = by + 8;
  g.fillStyle(0xd06a2a);
  g.fillCircle(wx, wy, 8);
  g.lineStyle(2, 0x8a3e16);
  g.strokeCircle(wx, wy, 8);
  g.fillStyle(0xf2d7b0);
  g.fillCircle(wx, wy, 2);
  g.lineStyle(2, 0x8a3e16);
  g.lineBetween(wx - 5, wy, wx + 5, wy);
  g.lineBetween(wx, wy - 5, wx, wy + 5);
  g.lineStyle(2, 0x5c3a24);
  g.lineBetween(bx, by, wx, wy - 3);
}

export function drawOxCart(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  dir: number,
  loaded: boolean,
): void {
  const ox = x + dir * 14;
  g.fillStyle(0x6b4634);
  g.fillEllipse(ox, y + 2, 18, 10);
  g.fillCircle(ox + dir * 8, y - 1, 4);
  g.fillStyle(0xf2e2c4, 0.8);
  g.fillCircle(ox + dir * 6, y + 3, 2);
  g.fillStyle(0x8a5a32);
  g.fillRect(x - 12, y - 8, 20, 11);
  g.lineStyle(1, 0x5c3a24);
  g.strokeRect(x - 12, y - 8, 20, 11);
  if (loaded) {
    g.fillStyle(0x3a3228);
    g.fillCircle(x - 4, y - 10, 3.5);
    g.fillCircle(x + 3, y - 9, 3);
  }
  g.fillStyle(0x2c2824);
  g.fillCircle(x - 6, y + 4, 3.2);
  g.fillCircle(x + 5, y + 4, 3.2);
  g.fillStyle(0xc4b49a);
  g.fillCircle(x - 6, y + 4, 1.2);
  drawWorker(g, x - dir * 4, y - 16, dir);
}

/** A small original oilfield hand: cap, plain jacket, no portrait likeness. */
export function drawWorker(g: Phaser.GameObjects.Graphics, x: number, y: number, dir = 1): void {
  g.fillStyle(0x5c6a72);
  g.fillRoundedRect(x - 5, y + 6, 10, 9, 2);
  g.fillStyle(0xe4c4a4);
  g.fillCircle(x, y + 3, 3.2);
  g.fillStyle(0x3e4a52);
  g.fillEllipse(x, y, 8, 3);
  g.fillRect(x - 1, y - 2, 2, 3);
  g.fillStyle(0x2c2824);
  g.fillCircle(x + dir * 1.2, y + 3, 0.6);
}

export function drawBrickFactory(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.fillStyle(0x8d5a45);
  g.fillRect(x, y + 16, w, h - 16);
  g.fillStyle(0x6e4030);
  for (let row = 0; row < 4; row++) {
    g.fillRect(x, y + 22 + row * 14, w, 2);
  }
  g.fillStyle(0x5c3828);
  g.fillRect(x + 6, y, 14, 22);
  g.fillStyle(0xd9cbb6, 0.7);
  g.fillCircle(x + 13, y - 2, 6);
  g.fillStyle(0x4a3428);
  g.fillRect(x + w * 0.4, y + h - 28, 16, 28);
  g.fillStyle(0xf2e2c4);
  g.fillRect(x + 8, y + 28, 18, 12);
  g.fillRect(x + w - 32, y + 28, 18, 12);
  g.fillStyle(0xf4e7c8);
  g.fillRect(x + w * 0.28, y + 18, w * 0.44, 14);
  g.lineStyle(1, 0x6b4630);
  g.strokeRect(x + w * 0.28, y + 18, w * 0.44, 14);
}

export function drawTank(g: Phaser.GameObjects.Graphics, x: number, y: number, ratio: number): void {
  g.fillStyle(0x8a9096);
  g.fillRoundedRect(x, y, 22, 26, 3);
  g.fillStyle(0x5c656c);
  g.fillRect(x, y + 4, 22, 4);
  g.fillStyle(0x2a241c, 0.9);
  const level = Math.max(2, 14 * Math.min(1, ratio));
  g.fillRect(x + 3, y + 20 - level, 16, level);
  g.lineStyle(2, 0x4a4038);
  g.strokeRoundedRect(x, y, 22, 26, 3);
}

/** Thick gray-blue barrel. Joints are drawn separately so every turn gets one flange. */
export function drawBoltedSegment(
  g: Phaser.GameObjects.Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  leak: boolean,
  alpha = 1,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const thick = 18;
  const px = dy / len;
  const py = -dx / len;
  const hx = px * (thick / 2);
  const hy = py * (thick / 2);
  const fill = leak ? 0xb85a3c : 0x738b96;
  const edge = leak ? 0x5c3024 : 0x3a332c;
  const hi = leak ? 0xe7c2b4 : 0xc5d5da;
  const path = () => {
    g.beginPath();
    g.moveTo(x1 + hx, y1 + hy);
    g.lineTo(x2 + hx, y2 + hy);
    g.lineTo(x2 - hx, y2 - hy);
    g.lineTo(x1 - hx, y1 - hy);
    g.closePath();
  };
  g.fillStyle(fill, alpha);
  path();
  g.fillPath();
  g.lineStyle(2.5, edge, alpha);
  path();
  g.strokePath();
  g.lineStyle(1.5, hi, alpha * 0.75);
  g.lineBetween(x1 + px * 3.2, y1 + py * 3.2, x2 + px * 3.2, y2 + py * 3.2);
}

export function drawFlange(g: Phaser.GameObjects.Graphics, x: number, y: number, leak: boolean, alpha = 1): void {
  const edge = leak ? 0x5c3024 : 0x3a332c;
  const fill = leak ? 0xd09a84 : 0x9aafb6;
  g.fillStyle(fill, alpha);
  g.fillCircle(x, y, 8);
  g.lineStyle(2.5, edge, alpha);
  g.strokeCircle(x, y, 8);
  g.fillStyle(0xf4e7c8, alpha);
  g.fillCircle(x, y, 2.3);
  g.fillStyle(edge, alpha);
  for (const [dx, dy] of [
    [0, -4.6],
    [0, 4.6],
    [-4.6, 0],
    [4.6, 0],
  ] as const) {
    g.fillCircle(x + dx, y + dy, 1.25);
  }
}

function hexPoints(cx: number, cy: number, rx: number, ry: number, seed: number, jitter: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    const wobble = 1 + ((((seed + 3) * (i + 5) * 17) % 100) / 100 - 0.5) * jitter;
    pts.push([cx + Math.cos(angle) * rx * wobble, cy + Math.sin(angle) * ry * wobble]);
  }
  return pts;
}

function trace(g: Phaser.GameObjects.Graphics, pts: Array<[number, number]>): void {
  g.beginPath();
  pts.forEach(([x, y], index) => (index === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
}

/** Irregular hex cavity cut into the dirt. Returns the top of the hole so a pipe can enter it. */
export function drawCarvedPocket(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ratio: number,
  seed: number,
): number {
  const rim = hexPoints(cx, cy, rx, ry, seed, 0.16);
  const hole = hexPoints(cx, cy + 1, rx * 0.84, ry * 0.82, seed + 1, 0.1);
  g.fillStyle(0x8d6248, 1);
  trace(g, rim);
  g.fillPath();
  g.lineStyle(3, 0x3a2418, 1);
  trace(g, rim);
  g.strokePath();
  g.fillStyle(0x241812, 1);
  trace(g, hole);
  g.fillPath();
  g.fillStyle(0x4a3024, 0.95);
  g.fillEllipse(cx, cy - ry * 0.28, rx * 0.55, ry * 0.16);
  const pool = Math.max(0, Math.min(1, ratio));
  if (pool > 0.04) {
    g.fillStyle(0x1a2428, 1);
    g.fillEllipse(cx, cy + ry * 0.16, rx * (0.42 + 0.28 * pool), ry * (0.22 + 0.2 * pool));
    g.fillStyle(0x8aa3a8, 0.9);
    g.fillEllipse(cx - rx * 0.08, cy + ry * 0.08, rx * 0.16, ry * 0.07);
  }
  g.lineStyle(2, 0x1a120e, 0.9);
  trace(g, hole);
  g.strokePath();
  return Math.min(...hole.map((point) => point[1]));
}

/** Cream sky, flat hills, bright grass, and a sharp cut into chocolate dirt. */
export function drawPosterCutaway(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): number {
  const grassY = y + Math.round(h * 0.36);
  g.fillStyle(0xf6edd4, 1);
  g.fillRect(x, y, w, grassY - y);
  g.fillStyle(0xa3aa8e, 1);
  g.beginPath();
  g.moveTo(x, grassY - 6);
  g.lineTo(x + w * 0.16, grassY - 28);
  g.lineTo(x + w * 0.34, grassY - 14);
  g.lineTo(x + w * 0.52, grassY - 34);
  g.lineTo(x + w * 0.74, grassY - 16);
  g.lineTo(x + w * 0.9, grassY - 26);
  g.lineTo(x + w, grassY - 8);
  g.lineTo(x + w, grassY);
  g.lineTo(x, grassY);
  g.closePath();
  g.fillPath();
  g.fillStyle(0x7f8a72, 1);
  g.beginPath();
  g.moveTo(x, grassY - 4);
  g.lineTo(x + w * 0.22, grassY - 16);
  g.lineTo(x + w * 0.48, grassY - 8);
  g.lineTo(x + w * 0.7, grassY - 18);
  g.lineTo(x + w, grassY - 6);
  g.lineTo(x + w, grassY);
  g.lineTo(x, grassY);
  g.closePath();
  g.fillPath();
  g.fillStyle(0x8fbf4a, 1);
  g.fillRect(x, grassY - 8, w, 8);
  g.fillStyle(0xb6d36a, 1);
  for (let i = 0; i < w; i += 16) {
    g.fillTriangle(x + i, grassY - 3, x + i + 5, grassY - 11, x + i + 10, grassY - 3);
  }
  g.fillStyle(0xf3e6c8, 1);
  g.fillRect(x, grassY - 1, w, 2);
  g.fillStyle(0x3a2418, 1);
  g.fillRect(x, grassY + 1, w, 3);
  g.fillStyle(0x6e4332, 1);
  g.fillRect(x, grassY + 4, w, y + h - (grassY + 4));
  g.fillStyle(0x7c513c, 0.55);
  g.fillTriangle(x + 8, y + h - 8, x + w * 0.4, grassY + 24, x + w * 0.72, y + h - 6);
  g.fillStyle(0x5c3828, 0.4);
  g.fillTriangle(x + w * 0.3, y + h - 4, x + w * 0.62, grassY + 40, x + w - 6, y + h * 0.7);
  const pocketY = y + h * 0.72;
  drawCarvedPocket(g, x + w * 0.62, pocketY, 34, 26, 0.85, 4);
  drawCarvedPocket(g, x + w * 0.3, y + h * 0.8, 22, 18, 0.6, 9);
  const py = grassY + 22;
  drawBoltedSegment(g, x + 28, py, x + w * 0.58, py, false, 1);
  drawBoltedSegment(g, x + w * 0.4, py, x + w * 0.4, pocketY - 20, false, 1);
  drawBoltedSegment(g, x + w * 0.4, pocketY - 20, x + w * 0.62, pocketY - 20, false, 1);
  for (const [jx, jy] of [
    [x + 28, py],
    [x + w * 0.4, py],
    [x + w * 0.58, py],
    [x + w * 0.4, pocketY - 20],
    [x + w * 0.62, pocketY - 20],
  ] as const) {
    drawFlange(g, jx, jy, false, 1);
  }
  return grassY;
}

export function drawWoodPlaque(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.fillStyle(0xc4a06a);
  g.fillRoundedRect(x, y, w, h, 3);
  g.lineStyle(2, 0x6b4630);
  g.strokeRoundedRect(x, y, w, h, 3);
  g.lineStyle(1, 0xf2e2c4, 0.7);
  g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 2);
}
