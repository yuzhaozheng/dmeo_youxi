// 杂兵：三种 AI，共用一套"状态机 + 物理 + 受击"。
//
// 设计原则：AI 只输出"往哪走、要不要攻击"，动作本身还是走 pixelfx 的 act，
// 所以杂兵的攻击和主角一样有起手、判定、收招，玩家能看清、能躲。

import { createAttack } from "../engine/act.js";
import { poseIdle, poseRun, poseJump, poseFall, drawPose } from "../engine/pose.js";
import { RAMPS } from "./tint.js";

export const KINDS = {
  grunt: {
    name: "锈兵",
    hp: 30,
    speed: 34,
    damage: 7,
    attack: "slash",
    range: 30,
    cool: 1.2,
    ramp: RAMPS.grunt,
    score: 100,
  },
  archer: {
    name: "寒弩",
    hp: 22,
    speed: 26,
    damage: 5,
    attack: "double",
    // 射程从 74 收到 58：原来它站太远，剑够不到，只能等它"憋不住"自己走过来，
    // 实测每波要拖 25 秒。收到 58 之后仍然比剑远，但节奏正常了。
    range: 58,
    cool: 1.9,
    ramp: RAMPS.archer,
    score: 150,
  },
  charger: {
    name: "冲卒",
    hp: 40,
    speed: 62,
    damage: 8,
    attack: "cleave",
    range: 40,
    cool: 2.2,
    ramp: RAMPS.charger,
    score: 250,
  },
};

export function createEnemy(kind, mods, x, groundY, seed = 1) {
  const K = KINDS[kind] ?? KINDS.grunt;
  const e = {
    kind,
    K,
    x,
    y: groundY,
    vx: 0,
    vy: 0,
    face: -1,
    onGround: true,
    hp: K.hp,
    maxHp: K.hp,
    state: "idle",
    stateT: 0,
    coolT: K.cool * 0.5,
    hurtT: 0,
    flashT: 0,
    attack: null,
    animT: 0,
    dead: false,
    deadT: 0,
    seed,
  };

  const setState = (s) => {
    if (e.state !== s) {
      e.state = s;
      e.stateT = 0;
    }
  };

  const startAttack = () => {
    const mod = mods[K.attack];
    if (!mod) return;
    e.attack = createAttack(mod, { x: e.x, y: e.y, flip: e.face < 0, seed: e.seed });
    e.attack.follow(e.x, e.y, e.face < 0);
    setState("attack");
  };

  return {
    e,
    get box() {
      return { x: e.x - 9, y: e.y - 34, w: 18, h: 34 };
    },

    update(dt, player, groundY) {
      e.stateT += dt;
      e.animT += dt;
      if (e.coolT > 0) e.coolT -= dt;
      if (e.flashT > 0) e.flashT -= dt;

      if (e.dead) {
        e.deadT += dt;
        // 死了就往下掉一点，然后停住
        if (e.deadT < 0.3) e.y = Math.min(groundY, e.y + 40 * dt);
        return;
      }
      if (e.hurtT > 0) {
        e.hurtT -= dt;
        e.x += e.vx * dt;
        e.vx *= 1 - 8 * dt;
        setState("hurt");
        return;
      }

      // ---- 攻击中
      if (e.attack) {
        e.attack.update(dt);
        e.attack.follow(e.x, e.y, e.face < 0);
        if (e.attack.done()) {
          e.attack = null;
          e.coolT = K.cool;
          setState("idle");
        }
        return;
      }

      const dx = player.x - e.x;
      const dist = Math.abs(dx);
      const dir = Math.sign(dx) || 1;
      e.face = dir;

      // ---- 打进死角的保险：僵持太久就主动逼近
      // 远程兵会站在 63px 处放箭，而剑只能捅到 26px。玩家原地连砍就永远够不到它，
      // 它也不肯靠近 —— 最后一波清不掉，整关卡死。所以给它一个"憋不住了"的计时：
      // 超过 6 秒没造成伤害就强行走到近身，保证任何组合都能被打破。
      e.staleT = (e.staleT ?? 0) + dt;
      const desperate = e.staleT > 6;
      if (desperate) e.staleT = 6; // 一直保持逼近，直到打出伤害

      // ---- 进入攻击距离就砍
      if (dist <= K.range && e.coolT <= 0 && !desperate) {
        startAttack();
        return;
      }

      // ---- 追击：太远就走过去，进了射程就停住等冷却
      // 注意别写 "太近就后退"，多个怪会互相推着原地抖，看起来像抽搐。
      let move = 0;
      if (desperate) move = dist > 16 ? dir : 0;
      else if (dist > K.range * 0.85) move = dir;

      // ---- 别站在玩家身上：留出一点距离，不然一堆怪叠成一个色块
      const MIN_GAP = 16;
      if (dist < MIN_GAP) move = -dir;

      e.vx = move * K.speed * (desperate ? 1.35 : 1);
      e.x += e.vx * dt;

      if (Math.abs(e.vx) > 4) setState("run");
      else setState("idle");
    },

    /** 和别的怪/玩家挤在一起时被推开（每帧由场景调一次）。 */
    separate(others, playerX, minGap = 15, playerGap = 17) {
      if (e.dead) return;
      // 怪与怪
      for (const o of others) {
        if (o === this || o.e.dead) continue;
        const d = e.x - o.e.x;
        if (Math.abs(d) < minGap) e.x += Math.sign(d || 1) * (minGap - Math.abs(d)) * 0.5;
      }
      // 怪与玩家
      const pd = e.x - playerX;
      if (Math.abs(pd) < playerGap) e.x += Math.sign(pd || 1) * (playerGap - Math.abs(pd)) * 0.6;
      e.x = Math.max(8, Math.min(312, e.x));
    },

    /** 挨打。返回实际伤害。参数和 dummy 保持一致：{ damage, fromX, push }。 */
    hit({ damage = 0, fromX = 0, push = 2.0 } = {}) {
      if (e.dead) return 0;
      e.hp = Math.max(0, e.hp - damage);
      e.flashT = 0.07;
      e.hurtT = 0.18;
      e.attack = null;
      e.staleT = 0; // 被打到就重新计时
      const dir = Math.sign(e.x - fromX) || 1;
      e.vx = dir * (55 + push * 18);
      if (e.hp <= 0) {
        e.dead = true;
        e.deadT = 0;
        setState("dead");
        return damage;
      }
      setState("hurt");
      return damage;
    },

    draw(frame) {
      const tint = e.flashT > 0 && Math.floor(e.flashT * 30) % 2 === 0 ? 0xffffffff : 0;
      let pose;
      let alpha = 1;
      switch (e.state) {
        case "attack":
          pose = e.attack ? e.attack.pose() : poseIdle(e.animT);
          break;
        case "run":
          pose = poseRun(e.animT, 0.85);
          break;
        case "hurt":
          pose = { ...poseFall(e.animT), lean: -8 };
          break;
        case "dead":
          // 倒地：往后翻 + 压下去，0.7 秒后抖动淡出
          pose = { ...poseFall(e.animT), lean: -14, crouch: 10 };
          if (e.deadT > 0.7) alpha = Math.max(0, 1 - (e.deadT - 0.7) / 0.5);
          break;
        default:
          pose = poseIdle(e.animT + e.seed * 0.37);
      }
      if (alpha <= 0) return;
      drawPose(frame, pose, e.x, e.y, e.face < 0, tint, K.ramp, alpha);
    },

    drawFx(frame, layer) {
      if (e.attack) e.attack.draw(frame, layer);
    },

    /** 攻击判定盒。 */
    hitbox() {
      if (!e.attack) return null;
      const a = e.attack;
      const active = a.hits.some((h) => a.t >= h.t && a.t <= h.t + 0.09);
      if (!active) return null;
      const first = a.t <= a.hits[0].t + 0.09;
      return {
        x: e.x + e.face * 6 - (e.face < 0 ? 24 : 0),
        y: e.y - 32,
        w: 24,
        h: 28,
        damage: Math.max(1, Math.round(K.damage * (first ? 1 : 0.4))),
      };
    },
  };
}
