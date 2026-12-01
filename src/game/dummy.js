// 假人：直接包 pixelfx core 的 Target —— 一个有弹簧的稻草靶，
// 会被打得后仰、闪白、掉稻草。M0 用它验证"打得到 + 有反馈"，M1 会换成真正的敌人。

import { Target } from "../../vendor/pixelfx/src/core/index.js";

export function createDummy(x, groundY, seed = 5) {
  // Target 内部的 x 是"相对它自己原点"的偏移；我们把它固定在 0，
  // 世界坐标通过 draw(C, W, H, X, Y) 的 X/Y 传进去（Target 的锚点是脚底正中）。
  const target = new Target(0, seed);
  return {
    x,
    y: groundY,
    hp: 100,
    maxHp: 100,
    hurtFlash: 0,
    dead: false,
    target,

    box() {
      return { x: this.x - 19, y: this.y - 52, w: 38, h: 52 };
    },

    hit(info) {
      target.hit({ push: info.push ?? 2.2, straw: info.straw ?? 14, flash: 0.06, shiver: 0.16 });
      this.hp = Math.max(0, this.hp - (info.damage ?? 8));
      this.hurtFlash = 0.08;
      if (this.hp <= 0) this.dead = true;
    },

    update(dt) {
      target.step(dt);
      if (this.hurtFlash > 0) this.hurtFlash -= dt;
    },

    draw(frame) {
      // Target 自己直接写帧缓冲，锚点是脚底正中，所以世界坐标直接当 X/Y 传。
      const { w: W, h: H, color: C } = frame;
      target.draw(C, W, H, Math.round(this.x), Math.round(this.y), false);
      target.drawStraw(C, W, H, Math.round(this.x), Math.round(this.y), false);
    },
  };
}


