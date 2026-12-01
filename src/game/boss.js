// Boss：三阶段，每阶段换一种打法。
//
// 为什么分阶段：我们只有一套骨架，靠"节奏变化 + 招式组合"制造压力，
// 比单纯堆血量有效得多。
//
//   阶段 1（100%~66%）  只用重砸，慢，好躲。教玩家看起手。
//   阶段 2（66%~33%）   重砸 + 劈砍，逼近变快，要开始用冲刺。
//   阶段 3（33%~0%）    三招混合，间隔缩短，必须稳住节奏。
//
// 阶段切换时给一个硬直空档：既是反打窗口，也让"换阶段"有戏剧性。

import { createAttack } from "../engine/act.js";
import { poseIdle, poseRun, poseFall, drawPose } from "../engine/pose.js";
import { RAMPS } from "./tint.js";

// 招式冷却：原来第二阶段 1.5s、第三阶段 1.05s，实测满血玩家撑不过 25 秒就被打光。
// 现在整体放慢 40%，第三阶段仍然比第一阶段快一倍，"越打越急"的感觉保留。
const PHASES = [
  { at: 1.0, moves: ["hammerSmash"], cool: 2.6, speed: 26, name: "I" },
  { at: 0.66, moves: ["hammerSmash", "cleave"], cool: 2.1, speed: 34, name: "II" },
  { at: 0.33, moves: ["cleave", "hammerSmash", "uppercut"], cool: 1.6, speed: 44, name: "III" },
];

// 200 → 180：实测"完全不躲"的玩家打到 Boss 只剩 8 点血就死了，
// 差一点点。降 10% 血量让第一关的 Boss 能被打赢，但依然需要认真打。
const HP = 180;
const REACH = 34;
// Boss 用 2 倍像素绘制：同一套骨架，放大一倍就是压迫感，也是"这不是普通杂兵"的视觉信号
const SCALE = 2;

export function createBoss(mods, x, groundY, seed = 99) {
  const b = {
    kind: "boss",
    // 单次伤害从 16 降到 10（每阶段 +3）：一个失误不该掉 1/6 血。
    // 实测满血也只能挨 7 下，按 12 算是 84 点，配合阶段递增就必死。
    K: { name: "监工", hp: HP, damage: 10, score: 1200, ramp: RAMPS.grunt },
    x,
    y: groundY,
    vx: 0,
    face: -1,
    hp: HP,
    maxHp: HP,
    state: "idle",
    stateT: 0,
    coolT: 1.4,
    hurtT: 0,
    flashT: 0,
    attack: null,
    animT: 0,
    dead: false,
    deadT: 0,
    seed,
    phase: 0,
    phaseFlash: 0,
    intro: 1.4,
    staleT: 0,
  };

  const setState = (s) => {
    if (b.state !== s) {
      b.state = s;
      b.stateT = 0;
    }
  };

  const phaseOf = (hpK) => {
    for (let i = PHASES.length - 1; i >= 0; i--) if (hpK <= PHASES[i].at) return i;
    return 0;
  };
  const ph = () => PHASES[b.phase] ?? PHASES[0];

  return {
    e: b,
    get box() {
      return { x: b.x - 13 * SCALE, y: b.y - 44 * SCALE, w: 26 * SCALE, h: 44 * SCALE };
    },
    get phaseIndex() {
      return b.phase;
    },
    get phaseName() {
      return ph().name;
    },
    get introDone() {
      return b.intro <= 0;
    },

    update(dt, player, groundY) {
      b.stateT += dt;
      b.animT += dt;
      if (b.coolT > 0) b.coolT -= dt;
      if (b.flashT > 0) b.flashT -= dt;
      if (b.phaseFlash > 0) b.phaseFlash -= dt;

      if (b.dead) {
        b.deadT += dt;
        return;
      }
      if (b.intro > 0) {
        b.intro -= dt;
        setState("idle");
        return;
      }
      if (b.hurtT > 0) {
        b.hurtT -= dt;
        b.x += b.vx * dt;
        b.vx *= 1 - 8 * dt;
        setState("hurt");
        return;
      }

      // 阶段切换：站定 + 闪白 + 硬直空档
      const want = phaseOf(b.hp / b.maxHp);
      if (want !== b.phase) {
        b.phase = want;
        b.phaseFlash = 1.0;
        b.attack = null;
        b.hurtT = 0.55;
        b.coolT = 0.5;
        setState("idle");
        return;
      }

      if (b.attack) {
        b.attack.update(dt);
        b.attack.follow(b.x, b.y, b.face < 0);
        if (b.attack.done()) {
          b.attack = null;
          b.coolT = ph().cool;
          setState("idle");
        }
        return;
      }

      const dx = player.x - b.x;
      const dist = Math.abs(dx);
      const dir = Math.sign(dx) || 1;
      b.face = dir;

      // 僵持保险：和杂兵同理，避免双方隔着距离互相够不到
      b.staleT = (b.staleT ?? 0) + dt;
      const desperate = b.staleT > 7;
      if (desperate) b.staleT = 7;

      if (dist <= REACH && b.coolT <= 0 && !desperate) {
        const moves = ph().moves;
        const pick = moves[Math.floor(b.animT * 2.7 + b.phase) % moves.length];
        const mod = mods[pick] ?? mods.cleave;
        if (mod) {
          b.attack = createAttack(mod, { x: b.x, y: b.y, flip: b.face < 0, seed: b.seed + Math.floor(b.animT) });
          b.attack.follow(b.x, b.y, b.face < 0);
          setState("attack");
          return;
        }
      }

      let move = 0;
      if (desperate) move = dist > 20 ? dir : 0;
      else if (dist > REACH * 0.8) move = dir;
      if (dist < 18) move = -dir;

      b.vx = move * ph().speed * (desperate ? 1.4 : 1);
      b.x += b.vx * dt;
      b.x = Math.max(16, Math.min(304, b.x));

      if (Math.abs(b.vx) > 4) setState("run");
      else setState("idle");
    },

    hit({ damage = 0, fromX = 0, push = 2.0 } = {}) {
      if (b.dead) return 0;
      b.hp = Math.max(0, b.hp - damage);
      b.flashT = 0.07;
      b.hurtT = 0.08; // Boss 硬直短，不然会被无限连
      b.staleT = 0;
      if (b.hp <= 0) {
        b.dead = true;
        b.deadT = 0;
        b.attack = null;
        setState("dead");
        return damage;
      }
      return damage;
    },

    draw(frame) {
      const tint = b.flashT > 0 && Math.floor(b.flashT * 30) % 2 === 0 ? 0xffffffff : 0;
      let pose;
      let alpha = 1;
      switch (b.state) {
        case "attack":
          pose = b.attack ? b.attack.pose() : poseIdle(b.animT);
          break;
        case "run":
          pose = poseRun(b.animT, 0.8);
          break;
        case "hurt":
          pose = { ...poseFall(b.animT), lean: -6 };
          break;
        case "dead":
          pose = { ...poseFall(b.animT), lean: -14, crouch: 12 };
          if (b.deadT > 1.0) alpha = Math.max(0, 1 - (b.deadT - 1.0) / 0.8);
          break;
        default:
          pose = poseIdle(b.animT);
      }
      if (alpha <= 0) return;
      const phTint = b.phaseFlash > 0 && Math.floor(b.phaseFlash * 20) % 2 === 0 ? 0xffffffff : tint;
      drawPose(frame, pose, b.x, b.y, b.face < 0, phTint, b.K.ramp, alpha, SCALE);
    },

    drawFx(frame, layer) {
      if (b.attack) b.attack.draw(frame, layer);
    },

    hitbox() {
      if (!b.attack) return null;
      const a = b.attack;
      const active = a.hits.some((h) => a.t >= h.t && a.t <= h.t + 0.09);
      if (!active) return null;
      const first = a.t <= a.hits[0].t + 0.09;
      const dmgBase = b.K.damage + b.phase * 3;
      return {
        x: b.face > 0 ? b.x + 6 : b.x - 6 - REACH,
        y: b.y - 42 * SCALE,
        w: REACH,
        h: 38 * SCALE,
        damage: Math.max(1, Math.round(dmgBase * (first ? 1 : 0.5))),
      };
    },

    separate(others, playerX) {
      if (b.dead) return;
      const gap = 26 * SCALE;
      const pd = b.x - playerX;
      if (Math.abs(pd) < gap) b.x += Math.sign(pd || 1) * (gap - Math.abs(pd)) * 0.4;
      b.x = Math.max(16, Math.min(304, b.x));
    },
  };
}

