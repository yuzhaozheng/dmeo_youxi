// 测试用的假玩家 AI（只给 tools/ 下的脚本用，不进游戏）。
//
// 为什么单独抽出来：之前每个探针脚本各写一份，都犯了同一个错——
// 无条件每 N 帧攻击一次，而玩家在攻击状态下物理是冻结的，
// 结果假玩家永远定在原地，测出来的"打不到 / 卡关"全是假的。
//
// 三种水平，用来区分"关卡难"和"AI 蠢"：
//   naive   走上去连砍，完全不躲（最像第一次玩的人）
//   careful 看到起手就往后撤一步，收招再打（像玩过一两关的人）
//   expert  看起手就冲刺躲无敌帧（像熟悉手感的人）

export function makeFakeInput() {
  const input = {
    _held: new Set(),
    _edge: new Set(),
    _cd: 0,
    _wantAttack: false,
    held: (a) => input._held.has(a),
    pressed(a) {
      if (!input._edge.has(a)) return false;
      input._edge.delete(a);
      return true;
    },
    peek: (a) => input._edge.has(a),
    take(a) {
      if (a !== "light") return false;
      // 只有 AI 明确说"现在可以打"才出招。
      // 早期版本这里无条件每 12 帧返回 true，结果假玩家永远停在攻击姿态（物理冻结），
      // 三种打法的差异被完全抹平，难度数据全是假的。
      if (!input._wantAttack) return false;
      if (input._cd > 0) return false;
      input._cd = 10;
      return true;
    },
    get axis() {
      return (input._held.has("right") ? 1 : 0) - (input._held.has("left") ? 1 : 0);
    },
    press(a) {
      if (!input._held.has(a)) input._edge.add(a);
      input._held.add(a);
    },
    release(a) {
      input._held.delete(a);
    },
    step() {},
    endFrame() {
      input._edge.clear();
      input._wantAttack = false;
    },
  };
  return input;
}

/**
 * 有没有敌人正在出招、且那一击快到人了。
 *
 * 这里必须读 act 自己的 hits[].t —— 每招的判定时刻差很远：
 * sword-slash 是 0.06，heavy-cleave 是 0.335，hammer-smash 是 0.15。
 * 早期版本写死窗口 [-0.2, 0.08]，结果只有剑的招式能触发，
 * 三种打法在冲卒/锤子面前完全一样，难度数据全是假的。
 */
export function threatNear(scene, lead = 0.25) {
  const bad = (a) => {
    if (!a || !a.hits?.length) return false;
    // 下一刀判定时刻离现在多近了
    for (const h of a.hits) {
      const dt = h.t - a.t;
      // 已经判定过但还在 0.1 秒内，或者马上要判定（lead 之内）
      if (dt > -0.1 && dt < lead) return true;
    }
    return false;
  };
  if (scene.enemies.some((e) => !e.e.dead && bad(e.e.attack))) return true;
  if (scene.boss && !scene.boss.e.dead && bad(scene.boss.e.attack)) return true;
  return false;
}

/** 最近的活目标。 */
function nearest(scene) {
  const p = scene.player.p;
  const targets = scene.enemies.filter((e) => !e.e.dead).map((e) => e.e);
  if (scene.boss && !scene.boss.e.dead) targets.push(scene.boss.e);
  if (!targets.length) return null;
  return targets.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
}

/**
 * 一帧的决策。
 * @param scene   createBattle 出来的场景
 * @param input   makeFakeInput() 出来的输入
 * @param style   naive | careful | expert
 * @param reach   进入这个距离就停下开打
 */
export function driveFakePlayer(scene, input, style = "naive", reach = 24) {
  const p = scene.player.p;
  // 每帧重置"这帧要不要出招"。之前只在 endFrame() 里清，而所有探针脚本都没调 endFrame，
  // 结果一次进射程之后就永远在出招 —— 三种打法数据完全一样，全是假象。
  input._wantAttack = false;

  // 攻击状态里物理冻结，这时候按方向键没意义
  if (p.state === "attack") {
    input._held.clear();
    return null;
  }

  const near = nearest(scene);
  if (!near) {
    input._held.clear();
    return null;
  }

  const d = near.x - p.x;
  const away = d > 0 ? "left" : "right";
  const toward = d > 0 ? "right" : "left";
  input._held.clear();
  p.face = d > 0 ? 1 : -1;

  // 现实玩家会去捡地上的心
  if (p.hp < p.maxHp * 0.6 && scene.pickups) {
    const hearts = scene.pickups.list.filter((k) => k.kind === "heart");
    if (hearts.length) {
      const h = hearts.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
      if (Math.abs(h.x - p.x) > 6) {
        input._held.add(h.x > p.x ? "right" : "left");
        return near;
      }
    }
  }

  // 打带跑：打完一套（attack 状态刚结束）就往后退一点，重新找机会。
  // 这是格斗游戏最核心的走位，没有它任何 Boss 都打不过。
  if (style !== "naive" && p._justAttacked) {
    input._held.add(away);
    return near;
  }

  if (style === "careful" && threatNear(scene) && Math.abs(d) < 40) {
    input._held.add(away);
    return near;
  }
  if (style === "expert" && threatNear(scene) && Math.abs(d) < 40) {
    // 冲刺要"按下沿"：先松开再按
    input.release("dash");
    input.press("dash");
    return near;
  }

  if (Math.abs(d) > reach) {
    input._held.add(toward);
  } else if (style === "naive" || !threatNear(scene)) {
    input._wantAttack = true;
  }
  return near;
}

/** 每帧开头调一次，推进攻击冷却，并记下"上一帧是不是刚出完招"。 */
export function tickFakeInput(input, player) {
  if (input._cd > 0) input._cd--;
  if (player) {
    const p = player.p ?? player;
    // 刚从攻击回到别的状态 = 一套招式打完了
    p._justAttacked = p._wasAttacking && p.state !== "attack";
    p._wasAttacking = p.state === "attack";
  }
}
