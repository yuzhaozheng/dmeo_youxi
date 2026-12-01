// 音效：全部用 WebAudio 现场合成，不加载任何音频文件。
//
// 为什么不用音频文件：这个项目从 M0 起就是"零资源、纯代码"，加几十个 wav 会把包体从
// 几十 KB 推到几 MB，小游戏主包就不够了。而打击音效本来就是噪声+包络，合成出来的
// 质量足够，还能按参数变调（同一个"挥砍"在不同武器上是不同音色）。
//
// 浏览器要求 AudioContext 必须由用户手势创建，所以这里是懒初始化：
// 第一次按键/触摸时才真正建 context。

/** 一颗白噪声缓冲，所有噪声类音效共用（重复播不占内存）。 */
function makeNoise(ctx, seconds = 1) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export function createAudio(enabled = true) {
  let ctx = null;
  let master = null;
  let noise = null;
  let on = enabled;
  let lastAt = new Map(); // 同一个音效的最小间隔，防止叠成噪声

  function init() {
    if (ctx) return true;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
      noise = makeNoise(ctx);
      return true;
    } catch {
      return false;
    }
  }

  function env(node, t0, a, d, peak = 1) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    node.connect(g);
    g.connect(master);
    return g;
  }

  /** 一段噪声（带低通/高通），用来做"破风""撞击"。 */
  function burst({ dur = 0.15, freq = 1200, q = 1, type = "lowpass", gain = 0.6, sweepTo = null }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 1;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, ctx.currentTime);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    f.Q.value = q;
    src.connect(f);
    env(f, ctx.currentTime, 0.004, dur, gain);
    src.start(ctx.currentTime);
    src.stop(ctx.currentTime + dur + 0.05);
  }

  /** 一个音高音（正弦/方波），用来做"叮""提示音""爆炸尾"。 */
  function tone({ freq = 440, to = null, dur = 0.2, type = "sine", gain = 0.3, delay = 0 }) {
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    env(o, t0, 0.006, dur, gain);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  /** 限流：同一个 key 在 gap 秒内只响一次。 */
  function throttle(key, gap) {
    const t = ctx.currentTime;
    const prev = lastAt.get(key) ?? -1e9;
    if (t - prev < gap) return false;
    lastAt.set(key, t);
    return true;
  }

  return {
    get enabled() {
      return on;
    },
    /** 开关（也会顺手恢复被浏览器挂起的 context）。 */
    setEnabled(v) {
      on = v;
      if (v) {
        init();
        ctx?.resume?.();
      }
    },
    /** 懒初始化：必须在用户手势里调用一次。 */
    unlock() {
      if (!init()) return false;
      if (ctx.state === "suspended") ctx.resume();
      return true;
    },

    /** 挥砍：高频噪声快速扫过，像刀破风。频率越高越尖（匕首），越低越钝（锤）。 */
    swing(kind = "sword") {
      if (!on || !ctx) return;
      if (!throttle("swing", 0.04)) return;
      const p = { sword: [2600, 900, 0.1], spear: [3200, 700, 0.14], hammer: [900, 260, 0.22], dagger: [3800, 1400, 0.07] }[kind] ?? [2600, 900, 0.1];
      burst({ dur: p[2], freq: p[0], sweepTo: p[1], type: "bandpass", q: 1.2, gain: 0.22 });
    },

    /** 命中：低频撞击 + 短噪声。heavy 时更闷更响。 */
    hit(heavy = false) {
      if (!on || !ctx) return;
      if (!throttle("hit", 0.03)) return;
      if (heavy) {
        tone({ freq: 130, to: 54, dur: 0.22, type: "sine", gain: 0.5 });
        burst({ dur: 0.14, freq: 800, type: "lowpass", gain: 0.5 });
        burst({ dur: 0.09, freq: 3000, type: "highpass", gain: 0.16 });
      } else {
        tone({ freq: 220, to: 110, dur: 0.1, type: "sine", gain: 0.3 });
        burst({ dur: 0.07, freq: 1400, type: "bandpass", q: 0.8, gain: 0.34 });
      }
    },

    /** 暴击：命中之上再叠一个亮"叮"。 */
    crit() {
      if (!on || !ctx) return;
      this.hit(true);
      tone({ freq: 1400, to: 2400, dur: 0.14, type: "triangle", gain: 0.22 });
      tone({ freq: 2100, dur: 0.1, type: "sine", gain: 0.12, delay: 0.03 });
    },

    /** 玩家受伤：下行的闷响。 */
    hurt() {
      if (!on || !ctx) return;
      if (!throttle("hurt", 0.1)) return;
      tone({ freq: 300, to: 90, dur: 0.26, type: "sawtooth", gain: 0.2 });
      burst({ dur: 0.12, freq: 600, type: "lowpass", gain: 0.3 });
    },

    /** 格挡：金属"铛"。 */
    block() {
      if (!on || !ctx) return;
      if (!throttle("block", 0.1)) return;
      tone({ freq: 1800, to: 1500, dur: 0.18, type: "square", gain: 0.12 });
      burst({ dur: 0.05, freq: 4000, type: "highpass", gain: 0.2 });
    },

    /** 敌人倒下：低频塌陷。 */
    kill() {
      if (!on || !ctx) return;
      if (!throttle("kill", 0.05)) return;
      tone({ freq: 200, to: 40, dur: 0.35, type: "sine", gain: 0.34 });
      burst({ dur: 0.3, freq: 500, sweepTo: 120, type: "lowpass", gain: 0.26 });
    },

    /** 跳跃 / 落地。 */
    jump() {
      if (!on || !ctx) return;
      if (!throttle("jump", 0.08)) return;
      tone({ freq: 320, to: 620, dur: 0.11, type: "triangle", gain: 0.16 });
    },
    land() {
      if (!on || !ctx) return;
      if (!throttle("land", 0.08)) return;
      burst({ dur: 0.08, freq: 400, type: "lowpass", gain: 0.2 });
    },

    /** 冲刺：短促风声。 */
    dash() {
      if (!on || !ctx) return;
      if (!throttle("dash", 0.1)) return;
      burst({ dur: 0.16, freq: 800, sweepTo: 3200, type: "bandpass", q: 0.7, gain: 0.22 });
    },

    /** 拾取：上行的两声"叮咚"。 */
    pickup() {
      if (!on || !ctx) return;
      if (!throttle("pickup", 0.05)) return;
      tone({ freq: 880, dur: 0.08, type: "triangle", gain: 0.2 });
      tone({ freq: 1320, dur: 0.12, type: "triangle", gain: 0.18, delay: 0.06 });
    },

    /** 换武器：一声短促的"咔"。 */
    swap() {
      if (!on || !ctx) return;
      if (!throttle("swap", 0.1)) return;
      burst({ dur: 0.04, freq: 2600, type: "bandpass", q: 2, gain: 0.2 });
      tone({ freq: 520, to: 700, dur: 0.07, type: "square", gain: 0.09 });
    },

    /** 连击数越高音越高：给正反馈。 */
    combo(n) {
      if (!on || !ctx) return;
      const f = Math.min(2200, 600 + n * 90);
      tone({ freq: f, dur: 0.09, type: "triangle", gain: 0.14 });
    },

    /** Boss 阶段切换：低频轰鸣 + 上行。 */
    phase() {
      if (!on || !ctx) return;
      tone({ freq: 70, to: 150, dur: 0.5, type: "sawtooth", gain: 0.3 });
      burst({ dur: 0.5, freq: 300, sweepTo: 2400, type: "bandpass", q: 0.7, gain: 0.24 });
    },

    /** 胜利 / 失败。 */
    win() {
      if (!on || !ctx) return;
      [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.22, type: "triangle", gain: 0.2, delay: i * 0.11 }));
    },
    lose() {
      if (!on || !ctx) return;
      [440, 370, 294, 220].forEach((f, i) => tone({ freq: f, dur: 0.3, type: "sawtooth", gain: 0.14, delay: i * 0.14 }));
    },
  };
}
