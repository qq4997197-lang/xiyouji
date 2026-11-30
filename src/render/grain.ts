import Phaser from "phaser";
import { GAME_H, GAME_W } from "./layout";

export function ensureGrain(scene: Phaser.Scene): void {
  if (scene.textures.exists("grain")) return;
  const tex = scene.textures.createCanvas("grain", 128, 128);
  if (!tex) return;
  const ctx = tex.getContext();
  const image = ctx.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    const shade = 120 + Math.floor(Math.random() * 90);
    image.data[i] = shade;
    image.data[i + 1] = shade;
    image.data[i + 2] = shade;
    image.data[i + 3] = 28 + Math.floor(Math.random() * 36);
  }
  ctx.putImageData(image, 0, 0);
  tex.refresh();
}

export function addGrain(scene: Phaser.Scene, depth = 30, alpha = 0.16): Phaser.GameObjects.TileSprite {
  ensureGrain(scene);
  const tile = scene.add.tileSprite(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, "grain");
  tile.setDepth(depth);
  tile.setAlpha(alpha);
  tile.setBlendMode(Phaser.BlendModes.MULTIPLY);
  return tile;
}
