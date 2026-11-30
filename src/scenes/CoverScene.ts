import Phaser from "phaser";
import { addPaper, preloadArt } from "../render/art";
import { GAME_W } from "../render/layout";
import { drawBanner, drawPosterCutaway, drawPosterFrame, drawSunburst } from "../render/paint";
import { FONT, INK } from "../render/theme";

export class CoverScene extends Phaser.Scene {
  private note!: Phaser.GameObjects.Text;

  constructor() {
    super("cover");
  }

  preload(): void {
    preloadArt(this);
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#e7b15a");
    const g = this.add.graphics();
    drawSunburst(g, GAME_W / 2, 250, 420);
    g.fillStyle(0xf3e6c8);
    g.fillRoundedRect(18, 78, GAME_W - 36, 430, 8);
    g.lineStyle(4, 0x6b4630);
    g.strokeRoundedRect(18, 78, GAME_W - 36, 430, 8);
    drawBanner(g, 46, 92, GAME_W - 92, 64);
    const vignette = this.add.container(0, 0);
    const plate = this.add.graphics();
    const grassY = drawPosterCutaway(plate, 28, 168, GAME_W - 56, 248);
    vignette.add(plate);
    vignette.add(this.add.image(108, grassY + 2, "oxcart").setOrigin(0.55, 0.92).setDisplaySize(118, 78));
    vignette.add(this.add.image(196, grassY + 2, "pumpjack").setOrigin(0.5, 1).setDisplaySize(92, 104));
    vignette.add(this.add.image(318, grassY + 2, "factory").setOrigin(0.5, 1).setDisplaySize(132, 108));
    vignette.add(
      this.add
        .text(318 + 28, grassY + 2 - 46, "严禁烟火", { fontFamily: FONT, fontSize: "11px", color: "#6b2418" })
        .setOrigin(0.5),
    );
    vignette.add(this.add.image(150, grassY + 1, "worker").setOrigin(0.5, 1).setDisplaySize(32, 54));
    const clip = this.make.graphics({}, false);
    clip.fillStyle(0xffffff);
    clip.fillRect(28, 168, GAME_W - 56, 248);
    vignette.setMask(clip.createGeometryMask());

    this.add.text(GAME_W / 2, 124, "吸油记", { fontFamily: FONT, fontSize: "42px", color: "#fff6df" }).setOrigin(0.5);
    this.add.text(GAME_W / 2, 430, "新手对局 · 跳过竞拍", { fontFamily: FONT, fontSize: "16px", color: INK }).setOrigin(0.5);
    this.add.text(GAME_W / 2, 456, "八分钟，六个游戏月。\n探油、铺管、择价卖给左右两厂。", {
      fontFamily: FONT,
      fontSize: "15px",
      color: INK,
      align: "center",
    }).setOrigin(0.5, 0);

    this.button(GAME_W / 2, 560, 230, 48, "开始新手局", () => {
      this.scene.start("match", { seed: Math.floor(Date.now() % 100000) + 1 });
    });
    this.button(GAME_W / 2, 616, 230, 36, "科技树（未开放）", () => {
      this.note.setText("科技树下一轮再开放。这一局只能多建，不能升级管子、牛车和油罐。");
    }, true);
    this.note = this.add
      .text(GAME_W / 2, 668, "本金 2500 · 两块中地 1000 · 第一套产线约 560", {
        fontFamily: FONT,
        fontSize: "12px",
        color: "#fff6df",
        align: "center",
        wordWrap: { width: 340, useAdvancedWrap: true },
      })
      .setOrigin(0.5);
    addPaper(this, 8);
    drawPosterFrame(this);
  }

  private button(x: number, y: number, w: number, h: number, label: string, onClick: () => void, quiet = false): void {
    const bg = this.add
      .rectangle(x, y, w, h, quiet ? 0x8a7560 : 0xf2d48a)
      .setStrokeStyle(3, 0x6b4630)
      .setInteractive({ useHandCursor: true });
    bg.on("pointerup", () => onClick());
    this.add.text(x, y, label, { fontFamily: FONT, fontSize: quiet ? "14px" : "20px", color: quiet ? "#f4e7c8" : INK }).setOrigin(0.5);
  }
}
