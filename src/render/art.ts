import Phaser from "phaser";
import { GAME_H, GAME_W } from "./layout";

const FILES: Record<string, string> = {
  "paper-grain": "art/paper-grain.jpg",
  pumpjack: "art/pumpjack.png",
  oxcart: "art/oxcart.png",
  factory: "art/factory.png",
  tank: "art/tank.png",
  worker: "art/worker.png",
  "icon-pan": "art/icon-pan.png",
  "icon-explore": "art/icon-explore.png",
  "icon-detect": "art/icon-detect.png",
  "icon-well": "art/icon-well.png",
  "icon-tank": "art/icon-tank.png",
  "icon-cart": "art/icon-cart.png",
  "icon-pipe": "art/icon-pipe.png",
  "icon-ore": "art/icon-ore.png",
  "icon-gas": "art/icon-gas.png",
  "icon-repair": "art/icon-repair.png",
};

export function preloadArt(scene: Phaser.Scene): void {
  for (const [key, file] of Object.entries(FILES)) {
    scene.load.image(key, file);
  }
}

export function addPaper(scene: Phaser.Scene, depth = 28, alpha = 0.2): void {
  if (!scene.textures.exists("paper-grain")) return;
  const tile = scene.add.tileSprite(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, "paper-grain");
  tile.setDepth(depth);
  tile.setAlpha(alpha);
  tile.setBlendMode(Phaser.BlendModes.MULTIPLY);
  tile.setTileScale(0.55);
}
