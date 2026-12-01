// 触屏：把手机屏幕切成左侧虚拟摇杆 + 右侧四个按键，映射到和键盘完全相同的"动作位"。
//
// 设计要点：
//   1. 摇杆不做"拖到哪算哪"，而是"手指按下的位置就是原点"——格斗游戏拇指不会精确对齐，
//      固定原点会经常滑出圈外。
//   2. 判定用"区域命中"，不是"按钮命中"：右侧整块按纵向三分之四切给四个键，容错大得多。
//   3. 按下即触发动作位的按下沿，和不做触摸模拟事件，直接喂给 engine/input 的回调。
//
// 这一层只在有触摸能力的设备上启用，桌面浏览器完全不受影响。

const STICK_R = 34; // 摇杆最大半径（CSS 像素）

/**
 * @param el 画布元素（用来算坐标）
 * @param press   (action) => void  —— 按下动作位
 * @param release (action) => void  —— 松开
 */
export function createTouch(el, press, release) {
  const touches = new Map(); // id -> { kind, action, ox, oy, ax, ay }
  let stick = null;

  const hasTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  function local(t) {
    const r = el.getBoundingClientRect();
    return { x: ((t.clientX - r.left) / r.width) * 100, y: ((t.clientY - r.top) / r.height) * 100 };
  }

  // 右侧按键布局：百分比坐标（相对画布），四宫格
  const BUTTONS = [
    { action: "light", x: 84, y: 74, label: "J" },
    { action: "heavy", x: 68, y: 84, label: "U" },
    { action: "jump", x: 92, y: 56, label: "K" },
    { action: "dash", x: 60, y: 66, label: "L" },
  ];
  const BUTTON_R = 11;

  function hitButton(p) {
    for (const b of BUTTONS) {
      const dx = p.x - b.x, dy = p.y - b.y;
      if (dx * dx + dy * dy <= BUTTON_R * BUTTON_R) return b.action;
    }
    return null;
  }

  function onStart(e) {
    for (const t of e.changedTouches) {
      const p = local(t);
      // 左侧 45% 是摇杆区
      if (p.x < 45 && !stick) {
        stick = { id: t.identifier, ox: p.x, oy: p.y, ax: 0 };
        touches.set(t.identifier, { kind: "stick" });
      } else {
        const a = hitButton(p);
        if (a) {
          touches.set(t.identifier, { kind: "button", action: a });
          press(a);
        }
      }
    }
    e.preventDefault();
  }

  function onMove(e) {
    for (const t of e.changedTouches) {
      const info = touches.get(t.identifier);
      if (!info || info.kind !== "stick" || !stick) continue;
      const p = local(t);
      const dx = p.x - stick.ox;
      const ax = Math.abs(dx) < 6 ? 0 : Math.sign(dx);
      if (ax !== stick.ax) {
        if (stick.ax === 1) release("right");
        if (stick.ax === -1) release("left");
        if (ax === 1) press("right");
        if (ax === -1) press("left");
        stick.ax = ax;
      }
    }
    e.preventDefault();
  }

  function onEnd(e) {
    for (const t of e.changedTouches) {
      const info = touches.get(t.identifier);
      if (!info) continue;
      touches.delete(t.identifier);
      if (info.kind === "stick") {
        if (stick?.ax === 1) release("right");
        if (stick?.ax === -1) release("left");
        stick = null;
      } else if (info.kind === "button") {
        release(info.action);
      }
    }
    e.preventDefault();
  }

  el.addEventListener("touchstart", onStart, { passive: false });
  el.addEventListener("touchmove", onMove, { passive: false });
  el.addEventListener("touchend", onEnd, { passive: false });
  el.addEventListener("touchcancel", onEnd, { passive: false });

  return {
    get active() {
      return hasTouch;
    },
    buttons: BUTTONS,
    buttonRadius: BUTTON_R,
    get stickActive() {
      return !!stick;
    },
  };
}

/**
 * 触屏 UI 是否该显示。
 *
 * 不能只看 navigator.maxTouchPoints —— 桌面 Chromium（含无头模式）会报 10，
 * 结果桌面上也冒出虚拟按键。真正可靠的判据是 CSS 媒体查询：
 * 主指针是"粗"的（手指）才显示，鼠标/触控板不显示。
 */
export const isTouchDevice = () =>
  globalThis.matchMedia?.("(pointer: coarse)")?.matches ?? false;
