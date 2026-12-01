// 姿态：把 pixelfx 的骨骼解算接进游戏。
//
// 角色不是贴图，是 pose（十几个关节点）→ posed()（解算成一组像素）。
// 好处：待机、走、跳、受击全都能程序化算出来，且姿态是按 12fps 台阶跳的，
// 所以 posed() 的 LRU 缓存会大量命中，解算成本很低（实测每帧 400~700 像素）。

import { posed, STAND, READY } from "../../vendor/pixelfx/src/core/index.js";
import { hex } from "../../vendor/pixelfx/src/core/color.js";
import { colored } from "../game/tint.js";

const WHITE = hex("#ffffff");

/** 待机：core 自带的 READY，加一点上下呼吸。 */
export function poseIdle(t) {
  const up = Math.floor(t * 3) & 1;
  return { ...READY, crouch: (READY.crouch ?? 0) + up, fy: (READY.fy ?? -21) + up, by: (READY.by ?? -21) + up };
}

/** 走：4 帧循环（接触 / 下沉 / 交叉 / 上弹），手臂跟腿反向摆。
 *  要点：跨步要大（前后脚差 20px 以上），身体前倾但不驼，重心有上下起伏。
 *  蹲姿要浅——crouch 超过 4 在 38px 高的人身上就像蹲着滑行了。 */
const RUN_KEYS = [
  // 接触：前脚落地，后手在前、前手在后（和腿反向）
  { ffx: 12, ffy: 0, fbx: -12, fby: -2, crouch: 2, lean: 2, fx: -5, fy: -19, bx: 12, by: -22 },
  // 下沉：后脚离地收起，手臂收到身体两侧
  { ffx: 8, ffy: -1, fbx: -9, fby: -8, crouch: 4, lean: 3, fx: 0, fy: -18, bx: 8, by: -20 },
  // 交叉：后腿荡到前面，身体最高，手臂交换
  { ffx: 2, ffy: -7, fbx: -2, fby: -3, crouch: 0, lean: 2, y: -1, fx: 8, fy: -21, bx: 0, by: -19 },
  // 上弹：蹬地展开
  { ffx: 9, ffy: -8, fbx: -7, fby: -1, crouch: 1, lean: 2, y: -2, fx: 4, fy: -22, bx: 6, by: -21 },
];

export function poseRun(t, speed01 = 1) {
  // speed01 让"慢走"和"快跑"是同一套姿势的不同速率
  const f = (t * 8 * Math.max(0.5, speed01)) % RUN_KEYS.length;
  const i = Math.floor(f), u = f - i;
  const a = RUN_KEYS[i], b = RUN_KEYS[(i + 1) % RUN_KEYS.length];
  // 腿和身体按 12fps 台阶跳（像手绘），不做线性插值，避免"滑步"
  const k = u < 0.5 ? a : b;
  return { ...READY, ...k };
}

/** 跳：屈膝上收，手往身体两侧带（不是举过头顶）。 */
export function poseJump(t) {
  return { ...READY, crouch: 4, lean: 2, ffx: 5, ffy: -9, fbx: -6, fby: -5, fx: 6, fy: -17, bx: 3, by: -16 };
}

/** 落：腿伸开准备接地，手张开保持平衡。 */
export function poseFall(t) {
  return { ...READY, crouch: 0, lean: 4, ffx: 10, ffy: -2, fbx: -9, fby: 0, fx: 8, fy: -22, bx: 2, by: -20 };
}

/** 跑动后仰（急停）。 */
export function poseSkid(t) {
  return { ...READY, lean: -6, crouch: 6, ffx: 10, ffy: -1, fbx: -9, fby: -1 };
}

// 4x4 Bayer 矩阵。像素画里的"淡出"不用 alpha，用有序抖动逐级掉像素——
// 这样颜色不脏、不糊，也是 pixelfx 自己处理 fade 的做法。
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * 把姿态画进帧缓冲。
 * (wx, wy) 是脚下（地面）的世界坐标；flip 朝左；tint 覆盖所有像素颜色（受击白闪用）；
 * ramp 是换色表；alpha < 1 时按 Bayer 抖动掉一部分像素（死亡淡出用）；
 * scale > 1 时每个像素画成 scale×scale 的方块（Boss 用，放大 = 压迫感）。
 */
export function drawPose(frame, pose, wx, wy, flip, tint = 0, ramp = null, alpha = 1, scale = 1) {
  const W = frame.w, H = frame.h, C = frame.color;
  const r = posed(pose);
  // 换色表是提前算好缓存的，这里只做一次查表
  const cols = ramp ? colored(r, ramp) : r.color;
  const bx = Math.round(wx), by = Math.round(wy);
  const dither = alpha < 1;
  const k = scale | 0;
  for (let i = 0; i < r.n; i++) {
    const px = flip ? bx - r.xs[i] * k - k : bx + r.xs[i] * k;
    const py = by + r.ys[i] * k;
    const col = tint || cols[i];
    for (let dy = 0; dy < k; dy++) {
      const y = py + dy;
      if (y < 0 || y >= H) continue;
      const row = y * W;
      for (let dx = 0; dx < k; dx++) {
        const x = px + dx;
        if (x < 0 || x >= W) continue;
        if (dither && BAYER[((y & 3) << 2) | (x & 3)] / 16 >= alpha) continue;
        C[row + x] = col;
      }
    }
  }
  return r;
}

/** 受击白闪：把姿态整片涂成白色（几帧就好，别久）。 */
export const flashTint = WHITE;

export { STAND, READY };


