import Phaser from "phaser";
import { MAP_COLS, PAD_COLS, PLAYER_NAME } from "../config";
import { TIER_LABEL } from "../coach";
import type { Match } from "../match";
import { cartVisualCol } from "../queries";
import type { CellPos, Pipe } from "../types";
import {
  CELL,
  PIPE_TOUCH_VIS,
  UNDER_VIS0,
  WORLD_H,
  WORLD_W,
  colCenter,
  colLeft,
  isPipeVis,
  pipeVisualRow,
  rowCenter,
  rowTop,
} from "./layout";
import { drawBoltedSegment, drawCarvedPocket, drawFlange } from "./paint";
import { FONT } from "./theme";

export type ToolId =
  | "pan"
  | "explore"
  | "detect"
  | "well"
  | "pipe"
  | "tank"
  | "cart"
  | "ore"
  | "gas"
  | "repair"
  | "demolish";

/** Grass / section line. Pipe rows begin on the next pixel. */
const SURFACE_Y = PIPE_TOUCH_VIS * CELL;
const FACTORY_W = 132;
const FACTORY_H = 108;

interface Pocket {
  fieldId: number;
  cx: number;
  cy: number;
  top: number;
  cols: Set<number>;
}

export class WorldView {
  readonly root: Phaser.GameObjects.Container;
  private readonly entities: Phaser.GameObjects.Container;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<string, Phaser.GameObjects.Text>();
  private ready = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly match: Match,
  ) {
    this.root = scene.add.container(0, 0);
    this.entities = scene.add.container(0, 0);
    this.marks = scene.add.graphics();
    this.root.add(this.entities);
  }

  redraw(time: number, preview: CellPos[], hover: { c: number; vr: number } | null, tool: ToolId): void {
    this.ensureTerrain();
    this.entities.removeAll(true);
    this.drawField(time, preview, hover, tool);
    this.syncLabels();
  }

  private ensureTerrain(): void {
    if (this.ready) return;
    this.ready = true;
    const terrain = this.scene.add.graphics();
    this.paintTerrain(terrain);
    this.root.addAt(terrain, 0);
    this.root.add(this.marks);
    this.root.bringToTop(this.entities);

    for (const side of ["left", "right"] as const) {
      const factory = this.scene.add.image(0, SURFACE_Y + 2, "factory");
      factory.setOrigin(0.5, 1);
      factory.setDisplaySize(FACTORY_W, FACTORY_H);
      factory.setPosition(side === "left" ? 78 : WORLD_W - 78, SURFACE_Y + 2);
      this.root.add(factory);
    }
  }

  private paintTerrain(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xf6edd4, 1);
    g.fillRect(0, 0, WORLD_W, SURFACE_Y);
    for (let i = 0; i < 14; i++) {
      const x = i * 160 - 30;
      g.fillStyle(i % 2 === 0 ? 0xa3aa8e : 0x8b947c, 1);
      g.beginPath();
      g.moveTo(x, SURFACE_Y - 4);
      g.lineTo(x + 36, SURFACE_Y - 26 - (i % 3) * 6);
      g.lineTo(x + 92, SURFACE_Y - 12);
      g.lineTo(x + 150, SURFACE_Y - 30);
      g.lineTo(x + 196, SURFACE_Y - 4);
      g.closePath();
      g.fillPath();
    }
    g.fillStyle(0x8fbf4a, 1);
    g.fillRect(0, SURFACE_Y - 9, WORLD_W, 9);
    g.fillStyle(0xb6d36a, 1);
    for (let x = 6; x < WORLD_W; x += 36) {
      g.fillTriangle(x, SURFACE_Y - 3, x + 5, SURFACE_Y - 12, x + 10, SURFACE_Y - 3);
    }
    g.fillStyle(0xf3e6c8, 1);
    g.fillRect(0, SURFACE_Y - 1, WORLD_W, 2);
    g.fillStyle(0x3a2418, 1);
    g.fillRect(0, SURFACE_Y + 1, WORLD_W, 3);
    g.fillStyle(0x6e4332, 1);
    g.fillRect(0, SURFACE_Y + 4, WORLD_W, WORLD_H - SURFACE_Y);
    let seed = 19;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const shades = [0x7a4e38, 0x5c3828, 0x81543c, 0x643c2c];
    for (let i = 0; i < 36; i++) {
      const x = rnd() * WORLD_W;
      const y = SURFACE_Y + 28 + rnd() * (WORLD_H - SURFACE_Y - 50);
      const w = 120 + rnd() * 180;
      const h = 48 + rnd() * 90;
      g.fillStyle(shades[i % shades.length]!, 0.28);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + w * (0.35 + rnd() * 0.25), y - h * (0.2 + rnd() * 0.35));
      g.lineTo(x + w, y + h * rnd() * 0.25);
      g.lineTo(x + w * (0.2 + rnd() * 0.3), y + h);
      g.closePath();
      g.fillPath();
    }
  }

  private drawField(time: number, preview: CellPos[], hover: { c: number; vr: number } | null, tool: ToolId): void {
    const state = this.match.state;
    this.marks.clear();
    if (tool === "pipe" || tool === "repair" || tool === "demolish") {
      this.marks.lineStyle(1, 0xf4e7c8, 0.2);
      for (let vr = 2; vr <= 4; vr++) {
        if (!isPipeVis(vr)) continue;
        for (let c = 0; c < MAP_COLS; c++) {
          if (state.plots[Math.floor(c / 5)]?.owner !== "you") continue;
          this.marks.strokeRect(colLeft(c) + 3, rowTop(vr) + 3, CELL - 6, CELL - 6);
        }
      }
    }

    const pockets = this.drawPockets();
    this.drawPipeNetwork(preview);
    this.drawWellbores(pockets);

    for (const well of state.wells) {
      const field = state.fields.find((item) => item.id === well.fieldId);
      const jack = this.scene.add.image(colCenter(well.col), SURFACE_Y + 2, "pumpjack");
      jack.setOrigin(0.5, 1);
      jack.setDisplaySize(68, 76);
      const pumping = well.buildLeft <= 0 && !!field && field.remaining > 0.5;
      jack.setAngle(pumping ? Math.sin(time * 2.2 + well.col) * 1.2 : 0);
      this.entities.add(jack);
    }
    for (const tank of state.tanks) {
      const sprite = this.scene.add.image(colCenter(tank.col), SURFACE_Y + 2, "tank");
      sprite.setOrigin(0.5, 1);
      sprite.setDisplaySize(34, 46);
      this.entities.add(sprite);
    }
    for (const rig of state.rigs) {
      const key = rig.kind === "ore" ? "icon-ore" : "icon-gas";
      const sprite = this.scene.add.image(colCenter(rig.col), SURFACE_Y + 2, key);
      sprite.setOrigin(0.5, 1);
      sprite.setDisplaySize(36, 40);
      if (rig.buildLeft > 0) sprite.setAlpha(0.7);
      this.entities.add(sprite);
    }
    for (const job of state.explorers) {
      const person = this.scene.add.image(colCenter(job.col), SURFACE_Y + 1, "worker");
      person.setOrigin(0.5, 1);
      person.setDisplaySize(28, 48);
      person.setY(person.y + Math.sin(time * 3 + job.col));
      this.entities.add(person);
    }
    const flagCols = new Set<number>();
    for (const id of ["you", "tiezhu", "shufen", "fugui"] as const) {
      state.flags[id].forEach((flag, col) => {
        if (flag) flagCols.add(col);
      });
    }
    this.marks.fillStyle(0xb33b32, 1);
    for (const col of flagCols) {
      if (state.wells.some((well) => well.col === col)) continue;
      const x = colLeft(col) + 8;
      this.marks.fillTriangle(x, SURFACE_Y - 20, x + 13, SURFACE_Y - 14, x, SURFACE_Y - 10);
      this.marks.lineStyle(2, 0x5c3a24, 1);
      this.marks.lineBetween(x, SURFACE_Y - 20, x, SURFACE_Y);
    }
    for (const cart of state.carts) {
      const sprite = this.scene.add.image(colCenter(cartVisualCol(cart)), SURFACE_Y + 1, "oxcart");
      sprite.setOrigin(0.55, 0.92);
      sprite.setDisplaySize(cart.cargo > 0 ? 104 : 96, 70);
      sprite.setFlipX(cart.dest === "left");
      this.entities.add(sprite);
    }

    if (hover && hover.c >= -PAD_COLS && hover.c < MAP_COLS + PAD_COLS && hover.vr >= 0) {
      this.marks.lineStyle(2, 0xf4e7c8, 0.8);
      this.marks.strokeRect(colLeft(hover.c) + 1, rowTop(hover.vr) + 1, CELL - 2, CELL - 2);
    }
  }

  private drawPockets(): Pocket[] {
    const state = this.match.state;
    const pockets: Pocket[] = [];
    for (const field of state.fields) {
      if (field.kind !== "oil") continue;
      const plot = state.plots[field.plot];
      if (!plot) continue;
      const revealed = field.cells.filter((cell) => state.revealed[plot.owner][cell.r]?.[cell.c]);
      for (const group of components(revealed)) {
        const xs = group.map((cell) => colCenter(cell.c));
        const ys = group.map((cell) => rowCenter(UNDER_VIS0 + cell.r));
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const rx = Math.max(30, (maxX - minX) / 2 + 22);
        const ry = Math.max(26, (maxY - minY) / 2 + 18);
        const ratio = field.initial > 0 ? field.remaining / field.initial : 0;
        const top = drawCarvedPocket(this.marks, cx, cy, rx, ry, ratio, field.id + group.length);
        pockets.push({
          fieldId: field.id,
          cx,
          cy,
          top,
          cols: new Set(group.map((cell) => cell.c)),
        });
      }
    }
    return pockets;
  }

  private drawPipeNetwork(preview: CellPos[]): void {
    const pipes = this.match.state.pipes;
    const leak = this.match.state.leak;
    const seen = new Set<string>();
    const segment = (a: CellPos, b: CellPos, leaking: boolean, alpha: number) => {
      const key = a.c < b.c || (a.c === b.c && a.r <= b.r) ? `${a.r}:${a.c}-${b.r}:${b.c}` : `${b.r}:${b.c}-${a.r}:${a.c}`;
      if (seen.has(key)) return;
      seen.add(key);
      drawBoltedSegment(
        this.marks,
        colCenter(a.c),
        rowCenter(pipeVisualRow(a.r)),
        colCenter(b.c),
        rowCenter(pipeVisualRow(b.r)),
        leaking,
        alpha,
      );
    };
    for (const pipe of pipes) {
      for (const [dc, dr] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const next = pipes.find((other) => other.owner === pipe.owner && other.c === pipe.c + dc && other.r === pipe.r + dr);
        if (!next) continue;
        segment(pipe, next, leaking(leak, pipe) || leaking(leak, next), 1);
      }
    }
    for (const pipe of pipes) {
      if (neighborCount(pipes, pipe) === 0) {
        const x = colCenter(pipe.c);
        const y = rowCenter(pipeVisualRow(pipe.r));
        drawBoltedSegment(this.marks, x - 10, y, x + 10, y, leaking(leak, pipe), 1);
      }
      drawFlange(this.marks, colCenter(pipe.c), rowCenter(pipeVisualRow(pipe.r)), leaking(leak, pipe), 1);
    }
    for (let i = 1; i < preview.length; i++) {
      const a = preview[i - 1]!;
      const b = preview[i]!;
      if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) !== 1) continue;
      segment(a, b, false, 0.45);
    }
    for (const cell of preview) {
      drawFlange(this.marks, colCenter(cell.c), rowCenter(pipeVisualRow(cell.r)), false, 0.45);
    }
  }

  private drawWellbores(pockets: Pocket[]): void {
    const state = this.match.state;
    for (const well of state.wells) {
      const choices = pockets.filter((pocket) => pocket.fieldId === well.fieldId);
      if (choices.length === 0) continue;
      const pocket =
        choices.find((item) => item.cols.has(well.col)) ??
        choices.slice().sort((a, b) => Math.abs(a.cx - colCenter(well.col)) - Math.abs(b.cx - colCenter(well.col)))[0]!;
      const x = colCenter(well.col);
      const onCol = state.pipes.filter((pipe) => pipe.owner === well.owner && pipe.c === well.col);
      const startY = onCol.length ? Math.max(...onCol.map((pipe) => rowCenter(pipeVisualRow(pipe.r)))) : SURFACE_Y + 8;
      const endY = Math.max(startY + 18, pocket.top + 2);
      this.boltedRun(x, startY, x, endY, onCol.length > 0);
      if (Math.abs(pocket.cx - x) > 10) {
        drawBoltedSegment(this.marks, x, endY, pocket.cx, endY, false, 1);
        drawFlange(this.marks, pocket.cx, endY, false, 1);
      }
    }
  }

  private boltedRun(x1: number, y1: number, x2: number, y2: number, skipFirstFlange: boolean): void {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.round(len / 34));
    const joints: Array<[number, number]> = [];
    for (let i = 0; i <= steps; i++) {
      joints.push([x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps]);
    }
    for (let i = 1; i < joints.length; i++) {
      const [ax, ay] = joints[i - 1]!;
      const [bx, by] = joints[i]!;
      drawBoltedSegment(this.marks, ax, ay, bx, by, false, 1);
    }
    joints.forEach(([jx, jy], index) => {
      if (index === 0 && skipFirstFlange) return;
      drawFlange(this.marks, jx, jy, false, 1);
    });
  }

  private syncLabels(): void {
    const state = this.match.state;
    const keep = new Set<string>();
    const put = (key: string, x: number, y: number, value: string, size: number, color: string) => {
      keep.add(key);
      let label = this.labels.get(key);
      if (!label) {
        label = this.scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color }).setOrigin(0.5, 0.5);
        this.root.add(label);
      }
      label.setPosition(x, y);
      label.setText(value);
      label.setColor(color);
      label.setFontSize(size);
    };
    put("left-name", 78, 16, "红旗炼油", 12, "#3c2418");
    put("right-name", WORLD_W - 78, 16, "建设炼油", 12, "#3c2418");
    put("sign-left", 78 + FACTORY_W * 0.21, SURFACE_Y + 2 - FACTORY_H * 0.42, "严禁烟火", 11, "#6b2418");
    put("sign-right", WORLD_W - 78 + FACTORY_W * 0.21, SURFACE_Y + 2 - FACTORY_H * 0.42, "严禁烟火", 11, "#6b2418");
    for (const plot of state.plots) {
      put(
        `plot-${plot.index}`,
        colLeft(plot.col0) + 8,
        SURFACE_Y - 16,
        `${PLAYER_NAME[plot.owner]}·${TIER_LABEL[plot.tier]}`,
        11,
        "#3c2418",
      );
      const label = this.labels.get(`plot-${plot.index}`);
      label?.setOrigin(0, 1);
    }
    for (const well of state.wells) {
      const field = state.fields.find((item) => item.id === well.fieldId);
      put(`well-${well.id}`, colCenter(well.col) + 24, SURFACE_Y - 58, `${Math.max(0, Math.floor(field?.remaining ?? 0))}`, 12, "#3c2418");
    }
    for (const tank of state.tanks) {
      put(`tank-${tank.id}`, colCenter(tank.col), SURFACE_Y - 36, `${Math.floor(tank.stored)}`, 11, "#3c2418");
    }
    for (const key of this.labels.keys()) {
      if (!keep.has(key)) {
        this.labels.get(key)?.destroy();
        this.labels.delete(key);
      }
    }
  }
}

function leaking(leak: Record<string, string>, pipe: Pipe): boolean {
  return Boolean(leak[`${pipe.r}:${pipe.c}`]);
}

function neighborCount(pipes: Pipe[], pipe: Pipe): number {
  let count = 0;
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    if (pipes.some((other) => other.owner === pipe.owner && other.c === pipe.c + dc && other.r === pipe.r + dr)) count++;
  }
  return count;
}

function components(cells: CellPos[]): CellPos[][] {
  const left = new Set(cells.map((cell) => `${cell.c},${cell.r}`));
  const byKey = new Map(cells.map((cell) => [`${cell.c},${cell.r}`, cell]));
  const groups: CellPos[][] = [];
  for (const start of cells) {
    const key = `${start.c},${start.r}`;
    if (!left.has(key)) continue;
    const group: CellPos[] = [];
    const stack = [start];
    left.delete(key);
    while (stack.length) {
      const current = stack.pop()!;
      group.push(current);
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nextKey = `${current.c + dc},${current.r + dr}`;
        if (!left.has(nextKey)) continue;
        left.delete(nextKey);
        stack.push(byKey.get(nextKey)!);
      }
    }
    groups.push(group);
  }
  return groups;
}
