// 波次：清完一波才刷下一波，每波最多 2 个。
//
// 为什么这样改：之前是"时间到就刷"，一波能同时涌 4 个，同屏上限还会把后续波次卡住，
// 结果就是打不完也刷不出（卡死）。改成"场上清空 → 等一小段 → 刷下一波"，
// 节奏清楚，也彻底没有死锁。

import { createEnemy } from "./enemy.js";

export const MAX_ALIVE = 2; // 同屏最多 2 个，打完再上
const GAP = 0.9; // 一波清空后，隔这么久刷下一波（留一点喘息）

export function createWaveRunner(waves, mods, groundY, screenW) {
  let index = 0; // 下一波的下标
  let gapT = 0; // 清空后的等待计时
  let t = 0;
  let seed = 1;
  let announced = false;

  return {
    get time() {
      return t;
    },
    /** 当前是第几波（从 1 开始，给 HUD 用）。 */
    get current() {
      return Math.min(index + 1, waves.length);
    },
    get total() {
      return waves.length;
    },
    /** 还没刷完，或者还有波次没开始。 */
    get done() {
      return index >= waves.length;
    },
    reset() {
      index = 0;
      gapT = 0;
      t = 0;
      seed = 1;
      announced = false;
    },

    /**
     * 返回本帧新生成的敌人。
     * 只有"场上一个活的都没有"时才会刷——这就是"打完再上"。
     */
    update(dt, aliveCount) {
      t += dt;
      if (index >= waves.length) return [];
      if (aliveCount > 0) {
        gapT = 0;
        return [];
      }
      // 第一波立刻出，之后给一点间隔
      if (index > 0) {
        if (gapT <= 0 && announced) {
          gapT = GAP;
        }
        if (gapT > 0) {
          gapT -= dt;
          if (gapT > 0) return [];
        }
      }

      const w = waves[index];
      index += 1;
      announced = true;

      const kinds = (w.kinds ?? ["grunt"]).slice(0, MAX_ALIVE);
      return kinds.map((k, j) => {
        const side = w.from === "left" ? -1 : w.from === "right" ? 1 : j % 2 ? 1 : -1;
        const x = side < 0 ? -12 : screenW + 12;
        return createEnemy(k, mods, x, groundY, seed++);
      });
    },
  };
}
