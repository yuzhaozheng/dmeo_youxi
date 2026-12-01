// 主角：状态机 + 物理 + 武器连招。
//
// 姿态来自 engine/pose.js（自己写的待机/走/跳/落），攻击姿态来自 pixelfx 的 act.poses。
// 物理（速度、重力、地面）是游戏自己的，act 里那些位移我们只当"表现"参考，不拿来当位移数据用。

import { createAttack } from "../engine/act.js";
import { poseIdle, poseRun, poseJump, poseFall, drawPose } from "../engine/pose.js";
import { RAMPS } from "./tint.js";
import { WEAPONS, WEAPON_MODS, nextWeapon, weaponById } from "./weapons.js";

export const PLAYER = {
  // 140 而不是 100：实测一关 6 波 + Boss 累计要吃 150 点以上的伤害，
  // 100 点血加满地的回血道具也补不回来，第一关必死。
  hp: 140,
  speed: 62,
  jumpV: -150,
  gravity: 620,
  w: 14,
  h: 36,
  dashSpeed: 190,
  dashTime: 0.18,
  dashCd: 0.45,
};

export function createPlayer(mods, x, groundY) {
  const p = {
    x,
    y: groundY, // 脚下
    vx: 0,
    vy: 0,
    face: 1,
    onGround: true,
    hp: PLAYER.hp,
    maxHp: PLAYER.hp,
    state: "idle",
    stateT: 0,
    hurtT: 0,
    iframe: 0,
    dashT: 0,
    dashCdT: 0,
    blocking: false,
    attack: null,
    comboIndex: 0,
    queued: false,
    animT: 0,
    flashT: 0,
    weapon: "sword",
    weaponSwapT: 0,
    specialCdT: 0,
    events: [],
  };

  const setState = (s) => {
    if (p.state !== s) {
      p.state = s;
      p.stateT = 0;
    }
  };

  const W = () => weaponById(p.weapon);

  function startAttack(i) {
    const combo = W().combo;
    const step = combo[i];
    if (!step) return;
    const mod = mods[step.id] ?? WEAPON_MODS[step.id];
    if (!mod) return;
    p.comboIndex = i;
    p.attack = createAttack(mod, { x: p.x, y: p.y, flip: p.face < 0, seed: 1 + i * 7 });
    p.attack.follow(p.x, p.y, p.face < 0);
    p.attackStep = step; // 伤害/范围挂在这次攻击上，切武器也不会串
    p.state = "attack";
    p.stateT = 0;
  }

  /** 切武器：动作中不许切，切了给一点硬直（换手要时间）。 */
  function swapWeapon() {
    if (p.attack || p.weaponSwapT > 0) return false;
    p.weapon = nextWeapon(p.weapon);
    p.weaponSwapT = 0.18;
    p.comboIndex = 0;
    p.queued = false;
    return true;
  }

  return {
    p,
    get attacking() {
      return p.state === "attack";
    },
    get weapon() {
      return W();
    },

    update(dt, input, groundY, worldW = 320) {
      p.stateT += dt;
      p.animT += dt;
      if (p.hurtT > 0) p.hurtT -= dt;
      if (p.iframe > 0) p.iframe -= dt;
      if (p.dashCdT > 0) p.dashCdT -= dt;
      if (p.flashT > 0) p.flashT -= dt;
      if (p.weaponSwapT > 0) p.weaponSwapT -= dt;
      if (p.specialCdT > 0) p.specialCdT -= dt;

      // ---- 切换武器（攻击中不许切）
      if (input.pressed("swap")) swapWeapon();

      // ---- 攻击进行中：只跑 act，物理几乎冻结
      if (p.attack) {
        p.attack.update(dt);
        p.attack.follow(p.x, p.y, p.face < 0);
        for (const e of p.attack.takeEvents()) p.events.push(e);

        // 连招：按过就排队，本段一结束立刻接下一段。
        // 不要求"在进度 55% 之后按"——那样 120ms 缓冲常常等不到窗口，连招就断了。
        const combo = W().combo;
        if (p.comboIndex < combo.length - 1 && input.take("light")) p.queued = true;

        if (p.attack.done()) {
          const next = p.comboIndex + 1;
          p.attack = null;
          if (p.queued && next < combo.length) {
            p.queued = false;
            startAttack(next);
          } else {
            p.queued = false;
            p.comboIndex = 0;
            setState("idle");
          }
        }
        return;
      }

      // ---- 受击硬直：什么都不做
      if (p.hurtT > 0) {
        p.x += p.vx * dt;
        p.vx *= 1 - 6 * dt;
        p.x = Math.max(10, Math.min(worldW - 10, p.x));
        return;
      }

      // ---- 冲刺
      if (p.dashT > 0) {
        p.dashT -= dt;
        p.x += p.face * PLAYER.dashSpeed * dt;
        p.x = Math.max(10, Math.min(worldW - 10, p.x));
        p.vy = 0;
        setState("dash");
        return;
      }

      // ---- 格挡（按住）
      p.blocking = input.held("block") && p.onGround;
      if (p.blocking) {
        p.vx = 0;
        setState("block");
        return;
      }

      // ---- 特殊技（重攻击键）
      if (input.pressed("heavy") && p.specialCdT <= 0) {
        const sp = W().special;
        const mod = mods[sp.id] ?? WEAPON_MODS[sp.id];
        if (mod) {
          p.comboIndex = 0;
          p.attack = createAttack(mod, { x: p.x, y: p.y, flip: p.face < 0, seed: 3 });
          p.attack.follow(p.x, p.y, p.face < 0);
          p.attackStep = { id: sp.id, damage: sp.damage, label: sp.label, heavy: true, reach: W().reach + 6 };
          p.specialCdT = sp.cooldown;
          p.state = "attack";
          p.stateT = 0;
          return;
        }
      }

      // ---- 起手
      if (input.pressed("light") || input.take("light")) {
        startAttack(0);
        return;
      }
      if (input.pressed("dash") && p.dashCdT <= 0) {
        p.dashT = PLAYER.dashTime;
        p.dashCdT = PLAYER.dashCd;
        p.iframe = Math.max(p.iframe, PLAYER.dashTime);
        return;
      }
      if (input.pressed("jump") && p.onGround) {
        p.vy = PLAYER.jumpV;
        p.onGround = false;
      }

      // ---- 水平移动
      const ax = input.axis;
      if (ax !== 0) {
        p.face = ax;
        p.vx = ax * PLAYER.speed;
      } else {
        p.vx *= 1 - 12 * dt;
      }
      p.x += p.vx * dt;
      p.x = Math.max(10, Math.min(worldW - 10, p.x));

      // ---- 重力
      if (!p.onGround) {
        p.vy += PLAYER.gravity * dt;
        p.y += p.vy * dt;
        if (p.y >= groundY) {
          p.y = groundY;
          p.vy = 0;
          p.onGround = true;
        }
      }

      // ---- 地面/空中状态
      if (!p.onGround) setState(p.vy < 0 ? "jump" : "fall");
      else if (Math.abs(p.vx) > 8) setState("run");
      else setState("idle");
    },

    /** 被打：扣血、击退、进入硬直。返回实际伤害。 */
    hurt(dmg, fromX, opts = {}) {
      if (p.iframe > 0 || p.state === "dead") return 0;
      let d = dmg;
      if (p.blocking) d = Math.round(dmg * 0.2);
      p.hp = Math.max(0, p.hp - d);
      p.hurtT = opts.stun ?? 0.22;
      p.flashT = 0.06;
      p.attack = null;
      p.comboIndex = 0;
      p.iframe = opts.iframe ?? 0.35;
      const dir = Math.sign(p.x - fromX) || 1;
      p.vx = dir * (opts.push ?? 90);
      p.vy = opts.lift ?? -40;
      p.onGround = false;
      p.state = p.hp <= 0 ? "dead" : "hurt";
      p.stateT = 0;
      return d;
    },

    draw(frame, t) {
      // 受击白闪
      const tint = p.flashT > 0 && Math.floor(p.flashT * 30) % 2 === 0 ? 0xffffffff : 0;
      let pose;
      switch (p.state) {
        case "attack":
          pose = p.attack ? p.attack.pose() : poseIdle(t);
          break;
        case "run":
          pose = poseRun(p.animT, 1);
          break;
        case "jump":
          pose = poseJump(p.animT);
          break;
        case "fall":
          pose = poseFall(p.animT);
          break;
        case "hurt":
        case "dead":
          pose = poseFall(p.animT);
          break;
        case "block":
          pose = { ...poseIdle(p.animT), crouch: 5, lean: -2, fx: 4, fy: -24, bx: 6, by: -23 };
          break;
        default:
          pose = poseIdle(p.animT);
      }
      // 切武器的时候抖一下，给个反馈
      const swap = p.weaponSwapT > 0 && Math.floor(p.weaponSwapT * 30) % 2 === 0 ? 1 : 0;
      drawPose(frame, pose, p.x + swap, p.y, p.face < 0, tint, RAMPS.hero);
    },

    /** 攻击特效分层画（角色身后 / 身前）。 */
    drawFx(frame, layer) {
      if (p.attack) p.attack.draw(frame, layer);
    },

    takeEvents() {
      const out = p.events.slice();
      p.events.length = 0;
      return out;
    },

    /** 攻击判定盒（世界坐标），没在攻击或不在判定窗口时返回 null。 */
    hitbox() {
      if (!p.attack) return null;
      const a = p.attack;
      // 只在 hits 时刻附近的 90ms 内有效
      const active = a.hits.some((h) => a.t >= h.t && a.t <= h.t + 0.09);
      if (!active) return null;
      // 多段 act（double-slash 两段、dagger-flurry 七段）不能每段都吃满伤害，
      // 否则一段招式打出好几倍。第一段满伤，后续段 40%。
      const first = a.t <= a.hits[0].t + 0.09;
      const step = p.attackStep ?? { damage: 8 };
      const base = step.damage ?? 8;
      // 每把武器的攻击距离不同：枪能站很远捅，匕首必须贴脸
      const reach = step.reach ?? W().reach;
      return {
        x: p.face > 0 ? p.x + 8 : p.x - 8 - reach,
        y: p.y - 34,
        w: reach,
        h: 30,
        damage: Math.max(1, Math.round(base * (first ? 1 : 0.4))),
        heavy: step.heavy ?? false,
        label: step.label ?? "",
      };
    },

    box() {
      return { x: p.x - PLAYER.w / 2, y: p.y - PLAYER.h, w: PLAYER.w, h: PLAYER.h };
    },
  };
}
