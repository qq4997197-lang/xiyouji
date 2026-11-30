import type { PlayerId } from "../config";

/** Low-saturation 1970s–80s workwear palette. No neon, no photographic tones. */
export const FONT = '"GameHan", "WenQuanYi Micro Hei", "Noto Sans SC", "Droid Sans Fallback", sans-serif';

export const INK = "#3c342c";
export const INK_SOFT = "#6d6256";
export const PAPER = 0xe7dcc6;
export const PAPER_CSS = "#e7dcc6";
export const PANEL = 0xf3ead8;
export const PANEL_EDGE = 0x6d5c4a;
export const GOOD = "#2f6a44";
export const BAD = "#8a4034";
export const WARN = "#8a6230";
export const CREAM = "#fffaf2";

export const OWNER_COLOR: Record<PlayerId, number> = {
  you: 0x6a8148,
  tiezhu: 0x8d5a45,
  shufen: 0x3e6a5c,
  fugui: 0x8a7040,
};

export function css(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export function priceColor(price: number): string {
  if (price >= 1.15) return GOOD;
  if (price >= 0.75) return WARN;
  return BAD;
}

export function bodyText(size: number, color = INK) {
  return { fontFamily: FONT, fontSize: `${size}px`, color };
}
