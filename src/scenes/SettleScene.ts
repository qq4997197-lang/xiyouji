import Phaser from "phaser";
import { STARTING_CASH } from "../config";
import type { Summary } from "../types";
import { addPaper, preloadArt } from "../render/art";
import { addGrain } from "../render/grain";
import { GAME_W } from "../render/layout";
import { drawBanner, drawPosterFrame, drawSunburst } from "../render/paint";
import { CREAM, FONT, INK, INK_SOFT, OWNER_COLOR } from "../render/theme";

export class SettleScene extends Phaser.Scene {
  private summary!: Summary;

  constructor() {
    super("settle");
  }

  preload(): void {
    preloadArt(this);
  }

  init(data: { summary?: Summary }): void {
    if (data.summary) this.summary = data.summary;
  }

  create(): void {
    if (!this.summary) {
      this.scene.start("cover");
      return;
    }
    this.cameras.main.setBackgroundColor("#e7b15a");
    const sky = this.add.graphics();
    drawSunburst(sky, GAME_W / 2, 80, 280);
    drawBanner(sky, 70, 16, GAME_W - 140, 52);
    this.add.text(GAME_W / 2, 42, "结算", { fontFamily: FONT, fontSize: "32px", color: "#fff6df" }).setOrigin(0.5);
    const you = this.summary.you;
    const headline = you.rank === 1 ? "这一局你排在最前" : you.rank === 4 ? "这一局垫了底" : `这一局你排第 ${you.rank}`;
    this.add.text(GAME_W / 2, 72, headline, { fontFamily: FONT, fontSize: "16px", color: INK_SOFT }).setOrigin(0.5);
    const rule = this.add.graphics();
    rule.fillStyle(0x8fbf4a, 1);
    rule.fillRect(28, 90, GAME_W - 56, 6);
    rule.fillStyle(0x3a2418, 1);
    rule.fillRect(28, 96, GAME_W - 56, 2);
    rule.fillStyle(0x6e4332, 1);
    rule.fillRect(28, 98, GAME_W - 56, 8);

    this.summary.rows.forEach((row, index) => {
      const y = 118 + index * 112;
      const mine = row.id === "you";
      this.add.rectangle(GAME_W / 2, y + 46, 360, 102, mine ? 0xf7edd4 : 0xf3e6c8).setStrokeStyle(mine ? 4 : 2, mine ? 0xb24532 : 0x6b4630);
      this.add.circle(36, y + 28, 14, OWNER_COLOR[row.id]);
      this.add.text(36, y + 28, `${row.rank}`, { fontFamily: FONT, fontSize: "14px", color: CREAM }).setOrigin(0.5);
      this.add.text(58, y + 16, row.name, { fontFamily: FONT, fontSize: "20px", color: INK });
      this.add.text(250, y + 18, `${Math.round(row.profit)} 元`, { fontFamily: FONT, fontSize: "20px", color: row.profit >= 0 ? "#2f6a44" : "#8a4034" });
      const avg = row.oilSold > 0.5 ? row.avgPrice.toFixed(2) : "—";
      this.add.text(58, y + 46, `售油 ${Math.round(row.oilSold)} 桶 · 均价 ${avg}`, {
        fontFamily: FONT,
        fontSize: "13px",
        color: INK_SOFT,
      });
      const expired = Math.round(row.expiredOil + row.expiredOre + row.expiredGas);
      this.add.text(58, y + 68, `罚款 ${Math.round(row.fines)} · 作废 ${expired > 0 ? expired : "无"}`, {
        fontFamily: FONT,
        fontSize: "13px",
        color: INK_SOFT,
      });
    });

    this.add.text(GAME_W / 2, 572, `利润 = 结算现金 − ${STARTING_CASH} 元。没卖掉的库存不算钱。`, {
      fontFamily: FONT,
      fontSize: "12px",
      color: INK_SOFT,
    }).setOrigin(0.5);
    this.add.text(GAME_W / 2, 592, "这一局只比利润，时代勋章还没开。", {
      fontFamily: FONT,
      fontSize: "12px",
      color: INK_SOFT,
    }).setOrigin(0.5);

    this.button(GAME_W / 2, 640, 200, 44, "再来一局", () => {
      this.scene.start("match", { seed: Math.floor(Date.now() % 100000) + 1 });
    });
    this.button(GAME_W / 2, 690, 200, 36, "返回封面", () => this.scene.start("cover"), true);
    this.add.text(GAME_W - 16, 78, `种子 ${this.summary.seed}`, { fontFamily: FONT, fontSize: "11px", color: INK_SOFT }).setOrigin(1, 0);
    addGrain(this, 6);
    addPaper(this, 9);
    drawPosterFrame(this);
  }

  private button(x: number, y: number, w: number, h: number, label: string, onClick: () => void, quiet = false): void {
    const bg = this.add.rectangle(x, y, w, h, quiet ? 0x8a7560 : 0xf2d48a).setStrokeStyle(3, 0x6b4630).setInteractive({ useHandCursor: true });
    bg.on("pointerup", () => onClick());
    this.add.text(x, y, label, { fontFamily: FONT, fontSize: "16px", color: quiet ? "#f4e7c8" : INK }).setOrigin(0.5);
  }
}
