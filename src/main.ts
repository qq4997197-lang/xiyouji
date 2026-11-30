import Phaser from "phaser";
import { CoverScene } from "./scenes/CoverScene";
import { MatchScene } from "./scenes/MatchScene";
import { SettleScene } from "./scenes/SettleScene";
import { GAME_H, GAME_W } from "./render/layout";
import "./style.css";

async function start(): Promise<void> {
  const ready = Promise.race([
    (async () => {
      await document.fonts.load('16px "GameHan"', "严禁烟火吸油记");
      await document.fonts.load('64px "GameHan"', "吸油记");
      await document.fonts.ready;
    })(),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]);
  await ready;
  boot();
}

function boot(): void {
  new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: GAME_W,
  height: GAME_H,
  backgroundColor: "#e7dcc6",
  banner: false,
  audio: { noAudio: true },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [CoverScene, MatchScene, SettleScene],
  input: { mouse: { preventDefaultWheel: true } },
  });
}

void start();
