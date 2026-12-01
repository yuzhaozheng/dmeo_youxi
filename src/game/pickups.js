// 拾取物：敌人死后掉的心/金币，走过去捡。
//
// 用 pixelfx 的 pickups 效果当"贴图"层：循环特效一直播，就是会闪的道具。
// 掉落用确定性随机（按关卡 + 波次），同一局里不会忽多忽少。

import { createFx } from "../../vendor/pixelfx/src/core/index.js";
import * as R from "../fx/registry.js";

const KINDS = {
  heart: {
    id: "heart",
    mod: () => R.heartPickup,
    value: 18, // 回血（10 太少：实测一局只回 10 点，等于没回）
    size: 10,
    life: 12,
    sound: "pickup",
  },
  coin: {
    id: "coin",
    mod: () => R.coinSpin,
    value: 30, // 加分
    size: 9,
    life: 7,
    sound: "pickup",
  },
  power: {
    id: "power",
    mod: () => R.powerStar,
    value: 1, // 加一层"势"，暂时只是加分倍率
    size: 12,
    life: 8,
    sound: "pickup",
  },
};

export function createPickups() {
  const list = [];
  const collected = []; // 本帧被捡到的，等场景结算

  return {
    list,
    clear() {
      list.length = 0;
      collected.length = 0;
    },

    /** 在 (x, y) 掉一个。type 传 undefined 时按概率随机。 */
    drop(x, y, type, seed = 1) {
      const t = type ?? pickType(seed);
      const K = KINDS[t];
      if (!K) return null;
      const p = {
        kind: t,
        K,
        x,
        y,
        vy: -70,
        vx: (seed % 2 ? 1 : -1) * 18,
        onGround: false,
        t: 0,
        life: K.life,
        fx: createFx(K.mod(), { x, y: y - 10, seed }),
        picked: false,
      };
      list.push(p);
      return p;
    },

    update(dt, player) {
      const px = player.p.x;
      const py = player.p.y;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.t += dt;

        // 落地
        if (!p.onGround) {
          p.vy += 620 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y >= py) {
            p.y = py;
            p.vy = 0;
            p.vx *= 0.3;
            p.onGround = true;
          }
        } else {
          p.x += p.vx * dt;
          p.vx *= 1 - 6 * dt;
        }

        // 特效跟着走
        p.fx.options.x = p.x;
        p.fx.options.y = p.y - 12;
        p.fx.update(dt);

        // 最后一秒闪烁提示要消失了
        const dying = p.life - p.t < 1.2;

        // 拾取判定（胶囊范围，比像素盒宽容）
        const dx = Math.abs(p.x - px);
        const dy = Math.abs(p.y - py);
        if (dx < 14 && dy < 26) {
          collected.push(p);
          list.splice(i, 1);
          continue;
        }
        if (p.t >= p.life) {
          list.splice(i, 1);
          continue;
        }
        p.dying = dying;
      }
    },

    draw(frame) {
      for (const p of this.list) {
        // 快消失时逐帧闪，别让人以为还能捡
        if (p.dying && Math.floor(p.t * 12) % 2 === 0) continue;
        p.fx.draw(frame, "front");
      }
    },

    /** 取走本帧被捡到的东西（场景拿来结算）。 */
    collect() {
      const out = collected.slice();
      collected.length = 0;
      return out;
    },
  };
}

/** 掉落概率：大部分是金币，心不少，power 稀有。
 *  心比原来（22%）调多了：实测一个"不会躲"的玩家在熔炉第 8 波就死了，
 *  第一关不该这么劝退。 */
function pickType(seed) {
  const r = ((seed * 9301 + 49297) % 233280) / 233280;
  if (r < 0.4) return "heart";
  if (r < 0.93) return "coin";
  return "power";
}

export { KINDS as PICKUP_KINDS };


