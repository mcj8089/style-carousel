// src/art/theme.js — 美术基调 / 层级顺序 / 风格标签 / 内联 SVG 分类图标
import { GAME } from "config/game.config.js";
import { TAGS, LEVELS } from "config/levels.js";
import { CATEGORY_ORDER } from "config/wardrobe.js";

/** UI 材质主题：只改 CSS 变量，不生成任何 UI 图片 */
export function applyTheme({ hue = GAME.theme.hue } = {}) {
  document.documentElement.style.setProperty("--hue", String(hue));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", `hsl(${hue} 55% 16%)`);
}

/** 与原版一致的 11 个分类（Hand 仅图集中存在，无入口） */
export const PLAY_CATEGORIES = [
  "Hair", "Dresses", "Top", "Skirt", "Trousers", "Shoes",
  "Bodies", "Eyebrows", "Eyes", "Lips", "Glasses"
];

/** 绘制层级：源码 Bodies(z=-1) 最底、Hair(z=100) 最上、其余 z=1 */
export const LAYER_ORDER = [
  "Bodies", "Shoes", "Trousers", "Skirt", "Top", "Dresses",
  "Eyebrows", "Eyes", "Lips", "Glasses", "Hand", "Hair"
];

/** 叠穿互斥：源码 game.js 的 5 条规则 */
export const EXCLUSIVE = {
  Dresses: ["Top", "Skirt", "Trousers"],
  Top: ["Dresses"],
  Skirt: ["Dresses", "Trousers"],
  Trousers: ["Dresses", "Skirt"]
};

export const DEPTH = { bg: 0, far: 1, model: 5, fx: 10, top: 20 };

/** 每件单品确定性地映射到一个风格键（评分用，本作原创数值） */
export function tagFor(key) {
  const [cat, num] = key.split("/");
  const ci = Math.max(0, CATEGORY_ORDER.indexOf(cat));
  const n = Number(num) || 1;
  return TAGS[(ci * 7 + n * 3) % TAGS.length];
}

/** 关卡 -> 背景色调：同一张底图靠 CSS/canvas 滤镜出变体，不额外产图 */
export const LEVEL_LOOK = {
  studio: { filter: "none", glow: "rgba(255,214,242,.10)" }
};

export function lookFor(level = 1) {
  const lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level - 1))];
  const h = lv?.hueShift || 0;
  return {
    filter: `hue-rotate(${h}deg) saturate(${1 + Math.abs(h) / 120}) brightness(${1 + h / 400})`,
    glow: `hsla(${(GAME.theme.hue + h + 360) % 360} 90% 80% / .12)`
  };
}

/** 分类图标：全部内联 SVG（UI 零出图） */
export const CATEGORY_ICONS = {
  Hair: '<svg viewBox="0 0 24 24"><path d="M4 13a8 8 0 0116 0v5c0 2-2 2-2 0v-5a6 6 0 00-12 0v5c0 2-2 2-2 0z"/></svg>',
  Dresses: '<svg viewBox="0 0 24 24"><path d="M9 3l3 2 3-2 3 4-2 2-1 12H9L8 9 6 7z"/></svg>',
  Top: '<svg viewBox="0 0 24 24"><path d="M8 3l4 3 4-3 5 4-3 4-2-1v11H8V10L6 11 3 7z"/></svg>',
  Skirt: '<svg viewBox="0 0 24 24"><path d="M8 4h8l1 3 4 13H3L7 7z"/></svg>',
  Trousers: '<svg viewBox="0 0 24 24"><path d="M7 3h10v8l-2 10h-3l-1-9-1 9H7l-2-10 2-8z"/></svg>',
  Shoes: '<svg viewBox="0 0 24 24"><path d="M3 12l5-5 4 5 4 1 5 3v3H3z"/><path d="M3 19h18"/></svg>',
  Bodies: '<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="3"/><path d="M6 21c0-6 2-9 6-9s6 3 6 9"/></svg>',
  Eyebrows: '<svg viewBox="0 0 24 24"><path d="M3 11c3-3 6-3 8-1M13 10c2-2 5-2 8 1"/></svg>',
  Eyes: '<svg viewBox="0 0 24 24"><path d="M2 12s4-5 10-5 10 5 10 5-4 5-10 5S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/></svg>',
  Lips: '<svg viewBox="0 0 24 24"><path d="M3 11c3-3 6-2 9 0 3-2 6-3 9 0-3 5-6 6-9 6s-6-1-9-6z"/></svg>',
  Glasses: '<svg viewBox="0 0 24 24"><circle cx="6" cy="13" r="4"/><circle cx="18" cy="13" r="4"/><path d="M10 12h4M2 11l2-3M22 11l-2-3"/></svg>',
  Hand: '<svg viewBox="0 0 24 24"><path d="M8 12V5a1.5 1.5 0 013 0v6-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v9c0 4-3 6-7 6-3 0-5-2-6-5l-1-3a1.5 1.5 0 013-1z"/></svg>'
};
