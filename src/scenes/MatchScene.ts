import Phaser from "phaser";
import { HELP_PAGES, TIER_LABEL } from "../coach";
import { PAD_COLS, PLAYER_NAME } from "../config";
import type { PlayerId } from "../config";
import { orthoBetween } from "../geo";
import { Match } from "../match";
import type { CellPos, Summary } from "../types";
import { addPaper, preloadArt } from "../render/art";
import { addGrain } from "../render/grain";
import { Hud } from "../render/hud";
import {
  CELL,
  FIELD_H,
  FIELD_Y,
  GAME_W,
  GROUND_ROW,
  UNDER_VIS0,
  VIS_ROWS,
  WORLD_H,
  WORLD_W,
  colCenter,
  colLeft,
  isPipeVis,
  pipeRFromVis,
} from "../render/layout";
import { drawPosterFrame } from "../render/paint";
import { CREAM, FONT, INK, OWNER_COLOR, PANEL, PANEL_EDGE } from "../render/theme";
import { WorldView, type ToolId } from "../render/worldView";

export class MatchScene extends Phaser.Scene {
  private match!: Match;
  private view!: WorldView;
  private hud!: Hud;
  private seed = 1;
  private panX = 0;
  private panY = 0;
  private anim = 0;
  private tool: ToolId = "pan";
  private pipePath: CellPos[] = [];
  private dragging = false;
  private panning = false;
  private panAnchor: { x: number; y: number; panX: number; panY: number } | null = null;
  private downAt: { x: number; y: number; c: number; vr: number } | null = null;
  private hover: { c: number; vr: number } | null = null;
  private introOpen = true;
  private helpOpen = false;
  private helpPage = 0;
  private helpTitle!: Phaser.GameObjects.Text;
  private helpBody!: Phaser.GameObjects.Text;
  private introRoot!: Phaser.GameObjects.Container;
  private helpRoot!: Phaser.GameObjects.Container;
  private banner = "";
  private bannerTone: "info" | "good" | "bad" = "info";
  private bannerUntil = 0;
  private seenLogs = 0;
  private endAt = 0;
  private handedOff = false;

  constructor() {
    super("match");
  }

  preload(): void {
    preloadArt(this);
  }

  init(data: { seed?: number }): void {
    this.seed = data.seed ?? Math.floor(Date.now() % 100000) + 1;
  }

  create(): void {
    this.time.removeAllEvents();
    this.endAt = 0;
    this.handedOff = false;
    this.introOpen = true;
    this.helpOpen = false;
    this.dragging = false;
    this.panning = false;
    this.pipePath = [];
    this.seenLogs = 0;
    this.banner = "";
    this.bannerUntil = 0;
    this.hover = null;
    this.downAt = null;
    this.panAnchor = null;
    this.tool = "pan";
    this.cameras.main.setBackgroundColor("#e7dcc6");
    this.match = new Match(this.seed);
    this.view = new WorldView(this, this.match);
    const maskG = this.make.graphics({}, false);
    maskG.fillStyle(0xffffff);
    maskG.fillRect(0, FIELD_Y, GAME_W, FIELD_H);
    this.view.root.setMask(maskG.createGeometryMask());

    const mine = this.match.state.plots.filter((plot) => plot.owner === "you");
    const mid = ((mine[0]?.col0 ?? 15) + (mine[mine.length - 1]?.col0 ?? 20) + 4) / 2;
    this.panX = colCenter(mid) - GAME_W / 2;
    this.panY = 0;
    this.clampPan();

    this.hud = new Hud(this, {
      onTool: (tool) => {
        this.tool = tool;
      },
      onSpeed: (speed) => this.match.setSpeed(speed),
      onToggleSell: (side) => {
        const you = this.match.state.players.you;
        const open = side === "left" ? !you.sellLeft : !you.sellRight;
        this.match.setSell("you", side, open);
        this.say(open ? (side === "left" ? "左厂开始收购" : "右厂开始收购") : side === "left" ? "左厂暂停收购" : "右厂暂停收购", "info");
      },
      onSellOre: () => this.sayResult(this.match.sellOre("you")),
      onSellGas: () => this.sayResult(this.match.sellGas("you")),
      onEarly: () => this.sayResult(this.match.tryEarlyFinish("you")),
      onHelp: () => this.showHelp(),
      onFocus: (id) => this.focus(id),
    });

    this.buildIntro();
    this.buildHelp();
    addGrain(this, 20, 0.1);
    addPaper(this, 26, 0.12);
    drawPosterFrame(this);
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onDown(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onUp(pointer));
    this.input.keyboard?.on("keydown-ONE", () => this.match.setSpeed(1));
    this.input.keyboard?.on("keydown-TWO", () => this.match.setSpeed(2));
    this.input.keyboard?.on("keydown-THREE", () => this.match.setSpeed(3));
    this.input.keyboard?.on("keydown-H", () => (this.helpOpen ? this.closeHelp() : this.showHelp()));
  }

  update(_time: number, delta: number): void {
    this.anim += delta / 1000;
    if (!this.introOpen && !this.helpOpen) this.match.update(delta / 1000);
    this.view.root.setPosition(-this.panX, FIELD_Y - this.panY);
    this.view.redraw(this.anim, this.dragging ? this.pipePath : [], this.hover, this.tool);
    if (this.match.state.logs.length !== this.seenLogs) {
      const last = this.match.state.logs[this.match.state.logs.length - 1];
      this.seenLogs = this.match.state.logs.length;
      if (last) {
        this.banner = last.text;
        this.bannerTone = last.tone;
        this.bannerUntil = this.time.now + 3200;
      }
    }
    const showBanner = this.time.now < this.bannerUntil ? this.banner : null;
    this.hud.refresh(this.match, showBanner, this.bannerTone);
    this.raiseFloats();
    if (this.match.state.phase === "ended" && !this.handedOff) {
      if (this.endAt === 0) this.endAt = this.time.now + 700;
      if (this.time.now >= this.endAt) {
        this.handedOff = true;
        const summary: Summary = this.match.summary();
        this.scene.start("settle", { summary });
      }
    }
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (this.modal()) return;
    const cell = this.cellAt(pointer);
    if (!cell) return;
    const point = this.point(pointer);
    if (this.tool === "pan") {
      this.panning = true;
      this.panAnchor = { x: point.x, y: point.y, panX: this.panX, panY: this.panY };
      return;
    }
    if (this.tool === "pipe") {
      if (isPipeVis(cell.vr)) {
        this.dragging = true;
        this.pipePath = [{ c: cell.c, r: pipeRFromVis(cell.vr) }];
      } else this.say("管道铺在草地下面的土层里", "info");
      return;
    }
    this.downAt = { x: point.x, y: point.y, c: cell.c, vr: cell.vr };
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    const point = this.point(pointer);
    this.hover = this.cellAt(pointer);
    if (this.panning && this.panAnchor) {
      this.panX = this.panAnchor.panX - (point.x - this.panAnchor.x);
      this.panY = this.panAnchor.panY - (point.y - this.panAnchor.y);
      this.clampPan();
      return;
    }
    if (!this.dragging) return;
    const cell = this.hover;
    if (!cell || !isPipeVis(cell.vr)) return;
    const last = this.pipePath[this.pipePath.length - 1];
    if (!last) return;
    const raw = { c: cell.c, r: pipeRFromVis(cell.vr) };
    const dx = Math.abs(raw.c - last.c);
    const dy = Math.abs(raw.r - last.r);
    const next = dx > dy ? { c: raw.c, r: last.r } : dy > dx ? { c: last.c, r: raw.r } : raw;
    if (next.c === last.c && next.r === last.r) return;
    for (const step of orthoBetween(last, next)) this.pushPipeStep(step);
    if (point.x < 28) this.panX -= 10;
    if (point.x > GAME_W - 28) this.panX += 10;
    this.clampPan();
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (this.dragging) {
      this.dragging = false;
      if (this.pipePath.length > 0) this.sayResult(this.match.tryPipe("you", this.pipePath));
      this.pipePath = [];
      return;
    }
    if (this.panning) {
      this.panning = false;
      this.panAnchor = null;
      return;
    }
    if (!this.downAt || this.modal()) {
      this.downAt = null;
      return;
    }
    const point = this.point(pointer);
    const moved = Math.hypot(point.x - this.downAt.x, point.y - this.downAt.y);
    if (moved < 14) this.tap(this.downAt.c, this.downAt.vr);
    this.downAt = null;
  }

  private tap(col: number, vr: number): void {
    const buildingTool = this.tool === "explore" || this.tool === "well" || this.tool === "tank" || this.tool === "cart" || this.tool === "ore" || this.tool === "gas";
    if (buildingTool && vr === 0) vr = GROUND_ROW;
    const ground = vr === GROUND_ROW;
    const under = vr - UNDER_VIS0;
    if (this.tool === "explore") {
      if (!ground) return this.say("点在自己的地面上", "info");
      return this.sayResult(this.match.tryExplorer("you", col));
    }
    if (this.tool === "detect") {
      if (under < 0 || under > 9) return this.say("探测仪要点在地下格子上", "info");
      return this.sayResult(this.match.tryDetector("you", col, under));
    }
    if (this.tool === "well") {
      if (!ground) return this.say("磕头机放在有红旗的地面上", "info");
      return this.sayResult(this.match.tryWell("you", col));
    }
    if (this.tool === "tank") {
      if (!ground) return this.say("油罐放在自己的地面上", "info");
      return this.sayResult(this.match.tryTank("you", col));
    }
    if (this.tool === "cart") {
      if (!ground) return this.say("牛车停在自己的地面上", "info");
      return this.sayResult(this.match.tryCart("you", col));
    }
    if (this.tool === "ore" || this.tool === "gas") {
      if (!ground) return this.say("建在探明资源上方的地面", "info");
      return this.sayResult(this.match.tryRig("you", col, this.tool === "ore" ? "ore" : "gas"));
    }
    if (this.tool === "repair" || this.tool === "demolish") {
      if (!isPipeVis(vr)) return this.say("点在土层里的管子上", "info");
      const pipeR = pipeRFromVis(vr);
      const act = this.tool === "repair" ? this.match.tryRepair("you", col, pipeR) : this.match.tryDemolish("you", col, pipeR);
      return this.sayResult(act);
    }
  }

  private pushPipeStep(step: CellPos): void {
    const tip = this.pipePath[this.pipePath.length - 1];
    const back = this.pipePath[this.pipePath.length - 2];
    if (back && back.c === step.c && back.r === step.r) this.pipePath.pop();
    else if (!tip || tip.c !== step.c || tip.r !== step.r) this.pipePath.push(step);
  }

  private cellAt(pointer: Phaser.Input.Pointer): { c: number; vr: number } | null {
    const point = this.point(pointer);
    if (point.y < FIELD_Y || point.y >= FIELD_Y + FIELD_H) return null;
    const x = point.x - this.view.root.x;
    const y = point.y - this.view.root.y;
    const c = Math.floor(x / CELL) - PAD_COLS;
    const vr = Math.floor(y / CELL);
    if (vr < 0 || vr >= VIS_ROWS) return null;
    return { c, vr };
  }

  private point(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: pointer.worldX, y: pointer.worldY };
  }

  private clampPan(): void {
    this.panX = Math.max(0, Math.min(WORLD_W - GAME_W, this.panX));
    this.panY = Math.max(0, Math.min(WORLD_H - FIELD_H, this.panY));
  }

  private focus(id: PlayerId): void {
    const plots = this.match.state.plots.filter((plot) => plot.owner === id);
    const first = plots[0];
    if (!first) return;
    this.panX = colLeft(first.col0) - 48;
    this.panY = 0;
    this.clampPan();
  }

  private say(text: string, tone: "info" | "good" | "bad"): void {
    this.banner = text;
    this.bannerTone = tone;
    this.bannerUntil = this.time.now + 3200;
  }

  private sayResult(result: { ok: boolean; msg: string }): void {
    if (result.msg) this.say(result.msg, result.ok ? "info" : "bad");
  }

  private modal(): boolean {
    return this.introOpen || this.helpOpen;
  }

  private raiseFloats(): void {
    for (const item of this.match.pullFloats()) {
      const color = item.tone === "good" ? "#2f6a44" : item.tone === "bad" ? "#8a4034" : INK;
      const label = this.add.text(colCenter(item.col), 18, item.text, { fontFamily: FONT, fontSize: "14px", color }).setOrigin(0.5);
      this.view.root.add(label);
      this.tweens.add({
        targets: label,
        y: label.y - 26,
        alpha: 0,
        duration: 1100,
        onComplete: () => label.destroy(),
      });
    }
  }

  private buildIntro(): void {
    const blocker = this.add.rectangle(GAME_W / 2, 360, GAME_W, 720, 0x3c342c, 0.28).setInteractive();
    const panel = this.add.rectangle(GAME_W / 2, 360, 360, 520, PANEL).setStrokeStyle(3, PANEL_EDGE);
    const title = this.add.text(GAME_W / 2, 130, "地已经分好了", { fontFamily: FONT, fontSize: "28px", color: INK }).setOrigin(0.5);
    const body = this.add.text(
      36,
      168,
      "新手局不竞拍。你拿到两块中地，每块按指导价 500 元，共扣 1000 元，手头还剩 1500 元。\n\n铁柱爱扩张，管子铺得野。淑芬算得细，会等高价再卖。富贵专等贵油，拖到最后可能卖不完。",
      { fontFamily: FONT, fontSize: "15px", color: INK, wordWrap: { width: 310, useAdvancedWrap: true }, lineSpacing: 4 },
    );
    this.introRoot = this.add.container(0, 0, [blocker, panel, title, body]).setDepth(40);
    this.match.state.plots.forEach((plot, index) => {
      const x = 66 + (index % 4) * 78;
      const y = 360 + Math.floor(index / 4) * 58;
      const chip = this.add.rectangle(x, y, 76, 46, OWNER_COLOR[plot.owner]).setStrokeStyle(2, PANEL_EDGE);
      const label = this.add
        .text(x, y, `${PLAYER_NAME[plot.owner]}\n${TIER_LABEL[plot.tier]}地 ${plot.pricePaid}`, {
          fontFamily: FONT,
          fontSize: "12px",
          color: CREAM,
          align: "center",
        })
        .setOrigin(0.5);
      this.introRoot.add([chip, label]);
    });
    const start = this.button(GAME_W / 2, 530, 160, 44, "开工", () => {
      this.introOpen = false;
      this.introRoot.setVisible(false);
      this.match.setPaused(false);
    });
    const how = this.button(GAME_W / 2, 584, 160, 36, "怎么玩", () => this.showHelp());
    this.introRoot.add([start.bg, start.label, how.bg, how.label]);
  }

  private buildHelp(): void {
    const blocker = this.add.rectangle(GAME_W / 2, 360, GAME_W, 720, 0x3c342c, 0.35).setInteractive();
    const panel = this.add.rectangle(GAME_W / 2, 350, 360, 500, PANEL).setStrokeStyle(3, PANEL_EDGE);
    this.helpTitle = this.add.text(GAME_W / 2, 130, "", { fontFamily: FONT, fontSize: "24px", color: INK }).setOrigin(0.5);
    this.helpBody = this.add.text(36, 170, "", {
      fontFamily: FONT,
      fontSize: "15px",
      color: INK,
      wordWrap: { width: 310, useAdvancedWrap: true },
      lineSpacing: 6,
    });
    const prev = this.button(110, 548, 90, 36, "上一页", () => this.stepHelp(-1));
    const next = this.button(210, 548, 90, 36, "下一页", () => this.stepHelp(1));
    const close = this.button(320, 548, 80, 36, "关闭", () => this.closeHelp());
    this.helpRoot = this.add
      .container(0, 0, [blocker, panel, this.helpTitle, this.helpBody, prev.bg, prev.label, next.bg, next.label, close.bg, close.label])
      .setDepth(50)
      .setVisible(false);
  }

  private showHelp(): void {
    this.helpOpen = true;
    this.helpPage = 0;
    this.renderHelp();
    this.helpRoot.setVisible(true);
    this.match.setPaused(true);
  }

  private closeHelp(): void {
    this.helpOpen = false;
    this.helpRoot.setVisible(false);
    if (!this.introOpen) this.match.setPaused(false);
  }

  private stepHelp(dir: number): void {
    this.helpPage = (this.helpPage + dir + HELP_PAGES.length) % HELP_PAGES.length;
    this.renderHelp();
  }

  private renderHelp(): void {
    const page = HELP_PAGES[this.helpPage]!;
    this.helpTitle.setText(page.title);
    this.helpBody.setText(page.body);
  }

  private button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void,
  ): { bg: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const bg = this.add.rectangle(x, y, w, h, 0xe7c98a).setStrokeStyle(2, PANEL_EDGE).setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, { fontFamily: FONT, fontSize: "16px", color: INK }).setOrigin(0.5);
    bg.on("pointerup", () => onClick());
    return { bg, label: text };
  }
}
