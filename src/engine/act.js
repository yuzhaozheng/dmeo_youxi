// ActRunner：把 pixelfx 的 act（动作）跑成一局游戏里的一次攻击。
//
// 只取它的纯数据：act.poses（姿态时间轴）、act.hits（判定时刻 + 手感参数）、act.dust（扬尘）。
// 不引用 createAct —— 那套自带坐标和假人，是给展示用的，不适合角色要跟物理走的游戏。
//
// 时间约定沿用 pixelfx：t = 0 是"特效的第一帧"，起手动作在 t < 0。所以整段从 poses[0][0] 开始。

import { poseAt } from "../../vendor/pixelfx/src/core/index.js";
import { createFx } from "../../vendor/pixelfx/src/core/index.js";

export function createAttack(mod, opts) {
  const act = mod.act ?? {};
  const track = act.poses ?? [[0, {}]];
  const hits = (act.hits ?? []).map((h) => ({ ...h })).sort((a, b) => a.t - b.t);
  const dust = (act.dust ?? []).map((d) => ({ ...d }));

  const from = track[0][0];
  const duration = mod.meta?.duration ?? 1;
  const to = Math.max(duration, track[track.length - 1][0]);

  let t = from;
  let nh = 0;
  let nd = 0;
  const events = []; // 本帧产生的判定事件，外部每帧取走

  // 特效实例：坐标跟着攻击者走（每帧由外部更新）
  const fx = createFx(mod, { ...opts, seed: opts.seed ?? 1 });

  return {
    mod,
    act,
    hits,
    get t() {
      return t;
    },
    get progress() {
      return (t - from) / (to - from);
    },
    done: () => t >= to,
    /** 还在起手（t < 0）：用来给"攻击前摇"做提示 */
    get winding() {
      return t < 0;
    },
    /** 把特效挪到攻击者当前坐标。 */
    follow(x, y, flip) {
      fx.options.x = x;
      fx.options.y = y;
      fx.options.flip = flip;
    },
    /** 取走本帧的判定事件（一击只发一次）。 */
    takeEvents() {
      const out = events.slice();
      events.length = 0;
      return out;
    },
    update(dt) {
      t += dt;
      // 特效自己的时钟从 t = 0 才开始（起手阶段刀光还没出）
      if (t >= 0) fx.update(dt);
      while (nh < hits.length && hits[nh].t <= t) {
        events.push({ hit: hits[nh], t });
        nh += 1;
      }
      while (nd < dust.length && dust[nd].t <= t) {
        events.push({ dust: dust[nd], t });
        nd += 1;
      }
    },
    /** 当前姿态（给攻击者画身体用）。 */
    pose() {
      const tt = mod.meta?.loop ? ((t % duration) + duration) % duration : t;
      return poseAt(track, tt);
    },
    draw(frame, layer) {
      if (t >= 0) fx.draw(frame, layer);
    },
  };
}


