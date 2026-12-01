// 波次：纯数据驱动。"这一关什么时候、在哪、刷几个什么怪"，全在 levels.js 里写。
// 调度器只负责读表、生成、回收。

import { createEnemy } from "./enemy.js";

/**
 * waves: [{ at: 秒, kinds: ["grunt", ...] , from: "left"|"right"|"both" }]
 * 生成位置在画面外一点，免得怪物凭空出现在玩家脸上。
 */
export function createWaveRunner(waves, mods, groundY, screenW) {
  const spawned = new Set();
  let t = 0;
  let seed = 1;

  return {
    get time() {
      return t;
    },
    reset() {
      spawned.clear();
      t = 0;
    },
    /** 返回本帧新生成的敌人列表。 */
    update(dt, aliveCount, maxAlive = 6) {
      t += dt;
      const out = [];
      for (let i = 0; i < waves.length; i++) {
        if (spawned.has(i)) continue;
        const w = waves[i];
        if (t < w.at) continue;
        // 同屏上限：到顶就整个停住，等场上腾出位置（不能只 break 一层）
        if (aliveCount + out.length + (w.kinds ?? ["grunt"]).length > maxAlive) break;
        spawned.add(i);
        const kinds = w.kinds ?? ["grunt"];
        kinds.forEach((k, j) => {
          const side = w.from === "left" ? -1 : w.from === "right" ? 1 : j % 2 ? 1 : -1;
          // 从画面外一点进来，同侧多个稍微错开，免得叠在同一个像素上
          const depth = Math.floor(j / 2) * 22;
          const x = side < 0 ? -14 - depth : screenW + 14 + depth;
          out.push(createEnemy(k, mods, x, groundY, seed++));
        });
      }
      return out;
    },
    /** 还有没有没刷出来的波次（用来判断"这一关打完了没"）。 */
    get done() {
      return spawned.size >= waves.length;
    },
    get total() {
      return waves.length;
    },
    get spawnedCount() {
      return spawned.size;
    },
  };
}
