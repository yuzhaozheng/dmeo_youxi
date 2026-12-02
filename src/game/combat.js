// 战斗结算：判定盒相交、伤害、击退、命中定格、打击特效。
//
// 关键点：一次攻击里的每个 hit 只能结算一次。pixelfx 的 act 里 double-slash 有两段、
// claw-swipe 有三段，所以用 "attack 实例 + hit 下标" 做去重键，不能只按 attack 去重。

import { createFx } from "../engine/safe-fx.js";
import * as R from "../fx/registry.js";

/** 判定窗口：hits[i].t 之后这么久内有效。 */
export const HIT_WINDOW = 0.09;

export function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * 找出攻击此刻"正在生效"的那一段 hit。
 * 返回 { hit, index } 或 null。
 */
export function activeHit(attack) {
  if (!attack) return null;
  for (let i = 0; i < attack.hits.length; i++) {
    const h = attack.hits[i];
    if (attack.t >= h.t && attack.t <= h.t + HIT_WINDOW) return { hit: h, index: i };
  }
  return null;
}

/** 已经结算过的 hit 集合（挂在 attack 实例上）。 */
export function hitFlags(attack) {
  if (!attack._hitFlags) attack._hitFlags = new Set();
  return attack._hitFlags;
}

/**
 * 一次攻击命中目标的完整处理：扣血、击退、定格、抖屏、火花、飘字。
 * 返回 true 表示这次真的打中了（用于播一次性反馈）。
 */
export function applyHit({ attack, hit, index, attacker, target, damage, time, floaters, sparkMod, numberMod }) {
  const flags = hitFlags(attack);
  if (flags.has(index)) return false;
  flags.add(index);

  target.hit({
    damage,
    push: hit.push ?? 2.0,
    straw: hit.straw ?? 12,
  });

  // 定格与抖屏直接用 pixelfx 调好的数
  if (time) time.hitstop(hit.stop ?? 0.12, hit.shake ?? 0.16, hit.amp ?? 2);

  const dir = attacker.p?.face ?? 1;
  // 取目标的世界坐标。
  // 坑：敌人是包装对象（位置在 .e.x / .e.y），只有假人和 Boss 直接把 x/y 放在自己身上。
  // 早期这里写成 target.x，打杂兵时就是 undefined，算出 NaN 的坐标传进特效工厂——
  // 结果特效内部的循环永不退出，整个页面卡死（不是"慢"，是真·死循环）。
  const tx = target.e?.x ?? target.x;
  const ty = target.e?.y ?? target.y;
  const px = attacker.p ? attacker.p.x : tx;
  // 火花画在双方之间，而不是攻击者身前固定 16px——
  // 不然敌人离得近时，火花会盖在攻击者自己身上，看不出打中了谁。
  const ok = Number.isFinite(tx) && Number.isFinite(ty);
  const hx = ok ? Math.round((px + tx) / 2) + dir * 4 : px + dir * 16;
  const hy = (ok ? ty : attacker.p?.y ?? 0) - 30;

  if (floaters && ok) {
    // floaters 可以是数组，也可以是 { push } —— 后者能带上"上限回收"的逻辑
    const add = typeof floaters.push === "function" ? (f) => floaters.push(f) : () => {};
    if (sparkMod) add({ fx: createFx(sparkMod, { x: hx, y: hy, flip: dir < 0, seed: 3 }), t: 0 });
    if (numberMod) add({ fx: createFx(numberMod, { x: hx, y: hy - 14, seed: 5, text: String(damage) }), t: 0 });
  }
  return true;
}

export function updateFloaters(floaters, dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.fx.update(dt);
    if (f.fx.done()) floaters.splice(i, 1);
  }
}

export function drawFloaters(floaters, frame) {
  for (const f of floaters) f.fx.draw(frame, "front");
}

export { R };



