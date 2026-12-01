// 输入：把物理按键收成几个"动作位"，游戏逻辑只看动作位，不看键。
//
// 动作位：left / right / jump / light / heavy / dash / block
// 除了"当前是否按下"，还提供 pressed()（这一帧刚按下的沿）和"缓冲"——
// 格斗游戏必须在"上一招还没收完"时也记住玩家按过，否则连招接不上。

const BINDINGS = {
  left: ["a", "arrowleft"],
  right: ["d", "arrowright"],
  up: ["w", "arrowup"],
  down: ["s", "arrowdown"],
  jump: ["k", "space"],
  light: ["j"],
  heavy: ["u"],
  swap: ["q", "e"],
  dash: ["l", "shift"],
  block: ["i"],
};

const BUFFER = 0.12; // 120ms 输入缓冲

export function createInput(keys) {
  const keyToAct = new Map();
  for (const [act, list] of Object.entries(BINDINGS)) for (const k of list) keyToAct.set(k, act);

  const held = new Set(); // 当前按下的动作
  const edge = new Set(); // 本帧新按下的动作
  const buffered = new Map(); // 动作 -> 剩余缓冲秒数

  /** 动作位按下：键盘和触屏共用同一条路径，所以手感一致。 */
  function press(a) {
    if (!a) return;
    held.add(a);
    edge.add(a);
    buffered.set(a, BUFFER);
  }
  function releaseAction(a) {
    if (!a) return;
    held.delete(a);
  }

  keys.onDown((k) => press(keyToAct.get(k)));
  keys.onUp((k) => releaseAction(keyToAct.get(k)));

  return {
    press,
    release: releaseAction,
    held: (a) => held.has(a),
    /** 本帧刚按下（edge），读一次就消掉。 */
    pressed(a) {
      if (!edge.has(a)) return false;
      edge.delete(a);
      return true;
    },
    /** 缓冲里还有没有（不消费）。 */
    peek(a) {
      return (buffered.get(a) ?? 0) > 0;
    },
    /** 取走缓冲，返回是否有效。用完清零，防一次按键触发两次。 */
    take(a) {
      const v = (buffered.get(a) ?? 0) > 0;
      if (v) buffered.delete(a);
      return v;
    },
    /** 每逻辑步推进缓冲计时。 */
    step(dt) {
      for (const [a, t] of buffered) {
        const n = t - dt;
        if (n <= 0) buffered.delete(a);
        else buffered.set(a, n);
      }
    },
    /** 帧末清掉没用掉的边沿（避免跨帧误触）。 */
    endFrame() {
      edge.clear();
    },
    /** 水平轴 -1 / 0 / 1。 */
    get axis() {
      return (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
    },
  };
}
