// 换色：pixelfx 的 posed() 出来的是灰皮人自己的配色（DUMMY_PAL，中性灰）。
// 游戏里要区分敌我、区分兵种，就按亮度把灰阶映射到另一条色带上——
// 明暗关系原样保留（所以体积感不丢），只换色相。这是像素游戏最常用的换色套路。

import { hex } from "../../vendor/pixelfx/src/core/color.js";

const lum = (c) => (0.299 * (c & 255) + 0.587 * ((c >>> 8) & 255) + 0.114 * ((c >>> 16) & 255)) / 255;

/** 把一条 hex 色带（暗→亮）解析成查找表：256 级亮度 → 颜色。 */
export function makeRamp(colors) {
  const stops = colors.map(hex);
  const n = stops.length;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (n - 1);
    const k = Math.min(n - 2, Math.floor(t));
    const u = t - k;
    const a = stops[k], b = stops[k + 1];
    const r = Math.round((a & 255) + ((b & 255) - (a & 255)) * u);
    const g = Math.round(((a >>> 8) & 255) + (((b >>> 8) & 255) - ((a >>> 8) & 255)) * u);
    const bl = Math.round(((a >>> 16) & 255) + (((b >>> 16) & 255) - ((a >>> 16) & 255)) * u);
    table[i] = (255 << 24) | (bl << 16) | (g << 8) | r;
  }
  return table;
}

/**
 * 把 posed() 的像素按亮度换成另一条色带。
 * 返回新的 Uint32Array（和 r.color 同长），调用方缓存起来即可。
 */
export function recolor(r, ramp) {
  const out = new Uint32Array(r.n);
  for (let i = 0; i < r.n; i++) {
    const c = r.color[i];
    if (!c) continue;
    out[i] = ramp[(lum(c) * 255) | 0];
  }
  return out;
}

/**
 * 只给"身体"换色，武器保持原色。
 *
 * posed() 出来的每个像素都带 src：>= 0 是身体上的格子，< 0 是武器/附加物。
 * 武器是钢的，跟着身体一起变红/变绿会很怪，所以单独跳过。
 */
export function recolorBody(r, ramp) {
  const out = new Uint32Array(r.n);
  const src = r.src;
  for (let i = 0; i < r.n; i++) {
    const c = r.color[i];
    if (!c) continue;
    if (src && src[i] < 0) {
      out[i] = c; // 武器：原色
      continue;
    }
    out[i] = ramp[(lum(c) * 255) | 0];
  }
  return out;
}

/** 预先算好一个姿态 + 色带的颜色表，带缓存（同一个 pose 只算一次）。 */
const cache = new WeakMap();
export function colored(r, ramp) {
  let m = cache.get(r);
  if (!m) cache.set(r, (m = new Map()));
  let cols = m.get(ramp);
  if (!cols) m.set(ramp, (cols = recolorBody(r, ramp)));
  return cols;
}

/** 常用色带。 */
export const RAMPS = {
  // 主角：暖白 + 品红围巾（对应 pixelfx 的 HERO_PAL 气质）
  hero: makeRamp(["#0d0a14", "#2a2438", "#4a4260", "#6f6688", "#a99fc0", "#ded6ec", "#ffffff"]),
  // 近战杂兵：锈红
  grunt: makeRamp(["#14060a", "#2e0f14", "#521a20", "#7a2a2c", "#a8483a", "#d4795a", "#f2b48c"]),
  // 远程杂兵：冷蓝
  archer: makeRamp(["#060c16", "#0e1e30", "#18324a", "#2a4c6a", "#45708c", "#6f9cb4", "#a8cbdc"]),
  // 冲锋杂兵：毒绿
  charger: makeRamp(["#0a1406", "#16280c", "#284418", "#3c6424", "#548436", "#7aa94e", "#a8cf76"]),
};


