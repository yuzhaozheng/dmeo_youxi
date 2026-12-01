// 时间：固定步长 + 命中定格（hitstop）+ 屏幕抖动。
//
// 定步长：逻辑永远走 1/60 秒，掉帧就补步（最多 5 步），不会出现"帧率低就跑得慢/快"。
// hitstop：格斗游戏的命根子。打中的瞬间把"逻辑时间"冻住 N 毫秒，画面还在但世界停摆，
//          松开后继续。视觉上就是那一下"顿"。
// 抖动：整数像素位移，像素游戏抖非整数会糊。

export const STEP = 1 / 60;
const MAX_CATCHUP = 5;

export function createTime() {
  let acc = 0;
  let freeze = 0; // 剩余定格秒数
  let shakeT = 0;
  let shakeMax = 0;
  let amp = 0;
  let clock = 0;

  return {
    /** 真实累计时间（含定格），给纯视觉的东西用。 */
    get clock() {
      return clock;
    },
    get frozen() {
      return freeze > 0;
    },

    /** 打一下：冻住 stop 秒，抖 shake 秒，幅度 amp 像素。 */
    hitstop(stop, shake = 0, amp = 0) {
      if (stop > 0) freeze = Math.max(freeze, stop);
      if (shake > 0) {
        shakeT = shakeMax = shake;
        this._amp = Math.max(this._amp ?? 0, amp);
      }
    },

    /** 当前抖动偏移（整数像素），[x, y]。 */
    get shake() {
      if (shakeT <= 0) return [0, 0];
      const k = (this._amp ?? 0) * (shakeT / shakeMax);
      const f = Math.floor(shakeT * 60);
      return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
    },

    /**
     * 推进一帧真实时间，回调若干次逻辑步。
     * onStep(dt) 只在"没被冻住"的时候调用；被冻住时时间照走但世界不动。
     */
    advance(realDt, onStep) {
      clock += realDt;
      if (shakeT > 0) {
        shakeT -= realDt;
        if (shakeT <= 0) this._amp = 0;
      }
      if (freeze > 0) {
        // 定格吃掉的也是真实时间，但不推逻辑
        freeze -= realDt;
        return 0;
      }
      acc += realDt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_CATCHUP) {
        acc -= STEP;
        onStep(STEP);
        steps += 1;
        if (freeze > 0) {
          // 这一刀打中了：本帧剩下的时间也算冻结
          acc = 0;
          break;
        }
      }
      // 补不上就丢掉，避免死亡螺旋
      if (acc > STEP * MAX_CATCHUP) acc = 0;
      return steps;
    },
  };
}
