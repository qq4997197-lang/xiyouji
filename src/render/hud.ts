import Phaser from "phaser";
import { PLAYER_IDS, PLAYER_NAME } from "../config";
import type { PlayerId, Speed } from "../config";
import { coachText, MONTH_LABELS } from "../coach";
import type { Match } from "../match";
import { crudeStored, formatClock, gasStored, monthIndex } from "../queries";
import { BOTTOM_Y, FIELD_Y, GAME_H, GAME_W } from "./layout";
import { BAD, CREAM, FONT, GOOD, INK, INK_SOFT, OWNER_COLOR, PANEL_EDGE, priceColor, css } from "./theme";
import type { ToolId } from "./worldView";

export interface HudActions {
  onTool: (tool: ToolId) => void;
  onSpeed: (speed: Speed) => void;
  onToggleSell: (side: "left" | "right") => void;
  onSellOre: () => void;
  onSellGas: () => void;
  onEarly: () => void;
  onHelp: () => void;
  onFocus: (id: PlayerId) => void;
}

const TOOLS: { id: ToolId; label: string }[] = [
  { id: "pan", label: "查看" },
  { id: "explore", label: "勘探" },
  { id: "detect", label: "探测" },
  { id: "well", label: "磕头机" },
  { id: "pipe", label: "管道" },
  { id: "tank", label: "油罐" },
  { id: "cart", label: "牛车" },
  { id: "ore", label: "矿架" },
  { id: "gas", label: "气井" },
  { id: "repair", label: "抢修" },
  { id: "demolish", label: "拆管" },
];

export class Hud {
  tool: ToolId = "pan";
  private readonly root: Phaser.GameObjects.Container;
  private readonly monthText: Phaser.GameObjects.Text;
  private readonly clockText: Phaser.GameObjects.Text;
  private readonly harvestText: Phaser.GameObjects.Text;
  private readonly cashText: Phaser.GameObjects.Text;
  private readonly coach: Phaser.GameObjects.Text;
  private readonly stock: Phaser.GameObjects.Text;
  private readonly purse: { id: PlayerId; text: Phaser.GameObjects.Text }[] = [];
  private readonly speeds: { speed: Speed; bg: Phaser.GameObjects.Rectangle }[] = [];
  private readonly tools = new Map<ToolId, Phaser.GameObjects.Rectangle>();
  private leftPrice!: Phaser.GameObjects.Text;
  private rightPrice!: Phaser.GameObjects.Text;
  private leftSell!: Phaser.GameObjects.Text;
  private rightSell!: Phaser.GameObjects.Text;
  private leftSellBg!: Phaser.GameObjects.Rectangle;
  private rightSellBg!: Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    private readonly actions: HudActions,
  ) {
    this.root = scene.add.container(0, 0).setDepth(12);
    const chrome = scene.add.graphics();
    chrome.fillStyle(0xc4a06a, 1);
    chrome.fillRect(0, 0, GAME_W, FIELD_Y);
    chrome.fillStyle(0xf3e6c8, 1);
    chrome.fillRoundedRect(6, 4, GAME_W - 12, FIELD_Y - 10, 4);
    chrome.lineStyle(3, 0x6b4630, 1);
    chrome.strokeRect(0, 0, GAME_W, FIELD_Y);
    chrome.fillStyle(0x5c4030, 1);
    chrome.fillRect(0, FIELD_Y - 5, GAME_W, 5);
    this.hangSign(chrome, 6, FIELD_Y + 2);
    this.hangSign(chrome, GAME_W - 106, FIELD_Y + 2);
    chrome.fillStyle(0x4a3428, 1);
    chrome.fillRoundedRect(6, 572, GAME_W - 12, GAME_H - 580, 8);
    chrome.lineStyle(3, 0x2e2218, 1);
    chrome.strokeRoundedRect(6, 572, GAME_W - 12, GAME_H - 580, 8);
    chrome.fillStyle(0xc4a06a, 1);
    for (const [rx, ry] of [
      [16, 582],
      [GAME_W - 16, 582],
      [16, GAME_H - 16],
      [GAME_W - 16, GAME_H - 16],
    ] as const) {
      chrome.fillCircle(rx, ry, 3);
    }
    this.root.add(chrome);

    const youHit = scene.add.rectangle(58, 22, 100, 28, 0xf3e6c8, 0).setInteractive({ useHandCursor: true });
    youHit.on("pointerup", () => actions.onFocus("you"));
    this.cashText = scene.add.text(12, 10, "现金 1500", { fontFamily: FONT, fontSize: "18px", color: INK });
    this.monthText = scene.add.text(168, 8, "一月", { fontFamily: FONT, fontSize: "16px", color: "#3c2418" });
    this.clockText = scene.add.text(214, 8, "8:00", { fontFamily: FONT, fontSize: "16px", color: "#3c2418" });
    this.harvestText = scene.add.text(168, 30, "已开采 0/6", { fontFamily: FONT, fontSize: "13px", color: INK_SOFT });
    this.root.add([youHit, this.cashText, this.monthText, this.clockText, this.harvestText]);

    ([1, 2, 3] as Speed[]).forEach((speed, index) => {
      const x = 312 + index * 30;
      const bg = scene.add.rectangle(x, 24, 26, 22, 0xf4e7c8).setStrokeStyle(1.5, 0x6b4630).setInteractive({ useHandCursor: true });
      const label = scene.add.text(x, 24, `${speed}×`, { fontFamily: FONT, fontSize: "12px", color: INK }).setOrigin(0.5);
      bg.on("pointerup", () => actions.onSpeed(speed));
      this.speeds.push({ speed, bg });
      this.root.add([bg, label]);
    });

    PLAYER_IDS.filter((id) => id !== "you").forEach((id, index) => {
      const x = 70 + index * 112;
      const hit = scene.add.rectangle(x, 54, 104, 18, 0xf3e6c8, 0).setInteractive({ useHandCursor: true });
      const text = scene.add.text(x, 54, PLAYER_NAME[id], { fontFamily: FONT, fontSize: "12px", color: css(OWNER_COLOR[id]) }).setOrigin(0.5);
      hit.on("pointerup", () => actions.onFocus(id));
      this.purse.push({ id, text });
      this.root.add([hit, text]);
    });

    this.leftPrice = scene.add.text(56, FIELD_Y + 16, "每桶 0.00", { fontFamily: FONT, fontSize: "14px", color: INK }).setOrigin(0.5, 0);
    this.rightPrice = scene.add.text(GAME_W - 56, FIELD_Y + 16, "每桶 0.00", { fontFamily: FONT, fontSize: "14px", color: INK }).setOrigin(0.5, 0);
    const leftTitle = scene.add.text(56, FIELD_Y + 5, "红旗炼油", { fontFamily: FONT, fontSize: "11px", color: "#6b2418" }).setOrigin(0.5, 0);
    const rightTitle = scene.add.text(GAME_W - 56, FIELD_Y + 5, "建设炼油", { fontFamily: FONT, fontSize: "11px", color: "#6b2418" }).setOrigin(0.5, 0);
    this.leftSellBg = this.sellButton(scene, 56, FIELD_Y + 40, "left");
    this.rightSellBg = this.sellButton(scene, GAME_W - 56, FIELD_Y + 40, "right");
    this.leftSell = scene.add.text(56, FIELD_Y + 40, "在收", { fontFamily: FONT, fontSize: "12px", color: CREAM }).setOrigin(0.5);
    this.rightSell = scene.add.text(GAME_W - 56, FIELD_Y + 40, "在收", { fontFamily: FONT, fontSize: "12px", color: CREAM }).setOrigin(0.5);
    this.root.add([leftTitle, rightTitle, this.leftPrice, this.rightPrice, this.leftSell, this.rightSell]);

    this.coach = scene.add.text(12, BOTTOM_Y + 6, "", {
      fontFamily: FONT,
      fontSize: "13px",
      color: INK,
      wordWrap: { width: 250, useAdvancedWrap: true },
    });
    this.stock = scene.add.text(12, BOTTOM_Y + 36, "", { fontFamily: FONT, fontSize: "13px", color: INK });
    const help = scene.add.rectangle(360, BOTTOM_Y + 16, 52, 24, 0xf4e7c8).setStrokeStyle(1.5, PANEL_EDGE).setInteractive({ useHandCursor: true });
    const helpText = scene.add.text(360, BOTTOM_Y + 16, "说明", { fontFamily: FONT, fontSize: "13px", color: INK }).setOrigin(0.5);
    help.on("pointerup", () => actions.onHelp());
    this.root.add([this.coach, this.stock, help, helpText]);

    const ore = this.smallButton(scene, 292, BOTTOM_Y + 42, "卖矿", actions.onSellOre);
    const gas = this.smallButton(scene, 352, BOTTOM_Y + 42, "卖气", actions.onSellGas);
    this.root.add([ore.bg, ore.label, gas.bg, gas.label]);

    TOOLS.forEach((tool, index) => this.tile(scene, index, tool.label, tool.id));
    const early = this.tile(scene, TOOLS.length, "收工");
    early.bg.on("pointerup", () => actions.onEarly());
    this.paintTools();
  }

  refresh(match: Match, banner: string | null, bannerTone: "info" | "good" | "bad"): void {
    const state = match.state;
    const month = monthIndex(state.time);
    this.monthText.setText(MONTH_LABELS[month] ?? "六月");
    const remain = Math.max(0, 480 - state.time);
    this.clockText.setText(formatClock(remain));
    this.harvestText.setText(`已开采 ${month}/6`);
    this.harvestText.setColor(month === 5 ? BAD : INK_SOFT);
    this.speeds.forEach((entry) => entry.bg.setFillStyle(entry.speed === state.speed ? 0xe7b15a : 0xf4e7c8));
    this.cashText.setText(`现金 ${Math.round(state.players.you.cash)}`);

    for (const purse of this.purse) {
      purse.text.setText(`${PLAYER_NAME[purse.id]} ${Math.round(state.players[purse.id].cash)}`);
    }

    const arrow = (dir: -1 | 0 | 1) => (dir > 0 ? "▲" : dir < 0 ? "▼" : "");
    this.leftPrice.setText(`每桶 ${state.prices.left.toFixed(2)}${arrow(state.prices.leftDir)}`);
    this.rightPrice.setText(`每桶 ${state.prices.right.toFixed(2)}${arrow(state.prices.rightDir)}`);
    this.leftPrice.setColor(priceColor(state.prices.left));
    this.rightPrice.setColor(priceColor(state.prices.right));
    const you = state.players.you;
    this.paintSell(this.leftSell, this.leftSellBg, you.sellLeft);
    this.paintSell(this.rightSell, this.rightSellBg, you.sellRight);

    const oil = Math.floor(crudeStored(state, "you"));
    const ore = Math.floor(you.ore);
    const gas = Math.floor(gasStored(state, "you"));
    const fine = Math.round(you.fines);
    this.stock.setText(`待售油 ${oil}  矿 ${ore}  气 ${gas}${fine > 0 ? `  罚 ${fine}` : ""}`);
    this.coach.setText(banner ?? coachText(state));
    this.coach.setColor(banner ? (bannerTone === "good" ? GOOD : bannerTone === "bad" ? BAD : INK) : INK_SOFT);
  }

  private hangSign(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.lineStyle(2, 0x6b4630, 1);
    g.lineBetween(x + 22, FIELD_Y - 5, x + 22, y);
    g.lineBetween(x + 78, FIELD_Y - 5, x + 78, y);
    g.fillStyle(0xf4e7c8, 1);
    g.fillRoundedRect(x, y, 100, 50, 4);
    g.lineStyle(2.5, 0x6b4630, 1);
    g.strokeRoundedRect(x, y, 100, 50, 4);
  }

  private tile(
    scene: Phaser.Scene,
    index: number,
    label: string,
    id?: ToolId,
  ): { bg: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const col = index % 6;
    const row = Math.floor(index / 6);
    const x = 14 + col * 64 + 30;
    const y = 604 + row * 62;
    const bg = scene.add.rectangle(x, y, 60, 56, 0xf4e7c8).setStrokeStyle(2, 0x5c4030).setInteractive({ useHandCursor: true });
    const bits: Phaser.GameObjects.GameObject[] = [bg];
    if (id) {
      const iconKey = toolIcon(id);
      const icon = scene.textures.exists(iconKey)
        ? scene.add.image(x, y - 8, iconKey).setDisplaySize(28, 28)
        : scene.add.rectangle(x, y - 8, 10, 10, 0x6b4630);
      if (id === "demolish" && icon instanceof Phaser.GameObjects.Image) icon.setTint(0xa33b32);
      bits.push(icon);
      bg.on("pointerup", () => {
        this.tool = id;
        this.actions.onTool(id);
        this.paintTools();
      });
      this.tools.set(id, bg);
    }
    const text = scene.add.text(x, y + 16, label, { fontFamily: FONT, fontSize: "11px", color: INK }).setOrigin(0.5);
    bits.push(text);
    this.root.add(bits);
    return { bg, label: text };
  }

  private paintTools(): void {
    for (const [id, bg] of this.tools) {
      bg.setFillStyle(id === this.tool ? 0xf0d08a : 0xf4e7c8);
      bg.setStrokeStyle(id === this.tool ? 3 : 2, id === this.tool ? 0xb24532 : 0x5c4030);
    }
  }

  private paintSell(label: Phaser.GameObjects.Text, bg: Phaser.GameObjects.Rectangle, open: boolean): void {
    label.setText(open ? "在收" : "不卖");
    bg.setFillStyle(open ? 0x3f6b45 : 0x8a4034);
  }

  private sellButton(scene: Phaser.Scene, x: number, y: number, side: "left" | "right"): Phaser.GameObjects.Rectangle {
    const bg = scene.add.rectangle(x, y, 52, 18, 0x3e6a5c).setInteractive({ useHandCursor: true });
    bg.on("pointerup", () => this.actions.onToggleSell(side));
    this.root.add(bg);
    return bg;
  }

  private smallButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
  ): { bg: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const bg = scene.add.rectangle(x, y, 52, 24, 0xf4e7c8).setStrokeStyle(1.5, PANEL_EDGE).setInteractive({ useHandCursor: true });
    const text = scene.add.text(x, y, label, { fontFamily: FONT, fontSize: "13px", color: INK }).setOrigin(0.5);
    bg.on("pointerup", () => onClick());
    return { bg, label: text };
  }
}

function toolIcon(id: ToolId): string {
  return `icon-${id === "demolish" ? "repair" : id}`;
}
