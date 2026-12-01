// 启动 + 主循环 + 场景切换。
//
// 一帧的顺序：读输入 → 推进逻辑（定步长，可能多步）→ 清屏 → 画 → 合成 → 上屏。
// 抖动用 CSS 位移整块画布，不重画像素。

import { makeCanvas, makeImage, keys, raf, now, fitScale, storage } from "./platform/web.js";
import { createAudio } from "./platform/audio.js";
import { createSave } from "./platform/save.js";
import { createTouch, isTouchDevice } from "./platform/touch.js";
import { createScreen } from "./engine/screen.js";
import { createTime } from "./engine/time.js";
import { createInput } from "./engine/input.js";
import { beginIris, beginOpen, drawIris, irisDone, stepIris } from "./engine/transition.js";
import { createBattle } from "./scenes/battle.js";
import { createTitle } from "./scenes/title.js";
import { createDebug } from "./debug.js";
import { painterFor } from "../vendor/pixelfx/src/core/index.js";
import { hex } from "../vendor/pixelfx/src/core/color.js";

const W = 320;
const H = 180;
const GROUND = 150;
const DARK = hex("#08070c");

const mount = document.getElementById("stage");
const view = makeCanvas(W, H, mount);
const screen = createScreen(W, H, GROUND, "ground", makeImage);
const time = createTime();
const input = createInput(keys());
const debug = createDebug();
const save = createSave(storage);
const audio = createAudio(!save.muted);

// ---- 音频解锁：浏览器要求 AudioContext 必须由用户手势创建
let audioReady = false;
function unlockAudio() {
  if (audioReady) return;
  audioReady = audio.unlock();
  if (audioReady) audio.setEnabled(!save.muted);
}
addEventListener("keydown", unlockAudio, { once: true });
addEventListener("pointerdown", unlockAudio, { once: true });
addEventListener("touchstart", unlockAudio, { once: true });

// ---- 触屏：把屏幕按键映射到同一套动作位
const touch = createTouch(
  view.el,
  (a) => input.press(a),
  (a) => input.release(a),
);
const touchUI = isTouchDevice();
document.body.classList.toggle("touch", touchUI);

// ---- 场景管理：标题 ⇄ 战斗，切换靠 iris 转场
let scene = null;
let trans = null; // 转场期间吃输入、不切场景
let pending = null; // 转场结束后要做的事

function toTitle() {
  scene = createTitle(screen, { audio, save });
  scene.onStart = (levelId) => {
    startBattle(levelId);
  };
}

function startBattle(levelId) {
  scene = createBattle(screen, time, levelId, {
    audio,
    save,
    onExit: () => {
      // 死了或通关：回标题。toTitle 会重新接上 onStart，不需要额外处理
      toTitle();
      transitionTo(() => {}, beginOpen(W, H));
    },
  });
  scene.input = input;
  // 进关也张一次 iris，接上标题那边的收拢
  transitionTo(() => {}, beginOpen(W, H));
}

function transitionTo(fn, tr) {
  trans = tr;
  pending = fn;
}

toTitle();

// ---- 画布按整数倍放大
function layout() {
  const maxW = window.innerWidth - (touchUI ? 8 : 32);
  const maxH = window.innerHeight - (touchUI ? 8 : 88);
  const k = fitScale(W, H, maxW, maxH);
  view.el.style.width = W * k + "px";
  view.el.style.height = H * k + "px";
  view.scale = k;
}
layout();
addEventListener("resize", layout);

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.key === "F1") {
    e.preventDefault();
    debug.toggle();
  }
  if (k === "m") {
    const next = !save.muted;
    save.setMuted(next);
    audio.setEnabled(!next);
    if (!next) unlockAudio();
  }
  // ESC：从战斗回标题
  if (e.key === "Escape" && scene && scene.player) {
    e.preventDefault();
    toTitle();
    transitionTo(() => {}, beginOpen(W, H));
  }
});

addEventListener("visibilitychange", () => {
  if (document.hidden) save.flush();
});
addEventListener("pagehide", () => save.flush());

let last = now();
function frame(ts) {
  const realDt = Math.min(0.1, (ts - last) / 1000) || 0;
  last = ts;
  if (!paused) tick(realDt);
  raf(frame);
}

/** 推进并画一帧。暂停时由外部手动调用（调试 / 自动化截图用）。 */
function tick(realDt) {
  const t0 = performance.now();
  const steps = time.advance(realDt, (dt) => {
    input.step(dt);
    stepScene(dt);
  });
  if (steps > 0) input.endFrame();

  screen.clear();
  scene.draw(screen.frame);
  if (trans) drawIris(screen.frame, trans, DARK);
  if (touchUI) drawTouchUI(screen.frame);
  debug.draw(screen.frame, scene.debugLines());

  const img = screen.present();
  const [sx, sy] = time.shake;
  view.shake(sx, sy, view.scale);
  view.present(img);
  debug.tick(realDt, performance.now() - t0);
  return steps;
}

function stepScene(dt) {
  if (trans) {
    stepIris(trans, dt);
    if (irisDone(trans)) {
      const fn = pending;
      trans = null;
      pending = null;
      fn?.();
    }
  }
  if (!scene) return;
  // 转场期间不接输入，但世界继续动（不然切场景会卡一下）
  if (!trans && scene.handleInput) scene.handleInput(input);
  scene.update(dt);
}

/** 触屏按键画在像素缓冲上：和游戏同分辨率，放大后是像素风的圆按钮。 */
function drawTouchUI(frame) {
  if (!scene || !scene.player) return;
  const C = frame.color;
  const put = (x, y, c) => {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    C[y * W + x] = c;
  };
  const disc = (cx, cy, r, c) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        put(cx + x, cy + y, c);
      }
  };
  const RIM = 0xff4a4460;
  const FILL = 0xcc2b2639;
  const ACTIVE = 0xee6ee7a0;
  const px = (v) => (v / 100) * W;
  const py = (v) => (v / 100) * H;
  for (const b of touch.buttons) {
    const cx = px(b.x), cy = py(b.y), r = Math.round((touch.buttonRadius / 100) * W * 0.42) + 3;
    const on = input.held(b.action);
    disc(cx, cy, r, on ? ACTIVE : FILL);
    disc(cx, cy, r, RIM);
  }
}

let paused = false;
raf(frame);

// 调试入口：控制台里能看状态、暂停后单步推进（自动化截图 / 录屏用）
globalThis.__xyx = {
  screen,
  time,
  input,
  get scene() {
    return scene;
  },
  debug,
  view,
  audio,
  save,
  touch,
  toTitle,
  startBattle,
  pause(v = true) {
    paused = v;
  },
  step(n = 1) {
    let s = 0;
    for (let i = 0; i < n; i++) s += tick(1 / 60) > 0 ? 1 : 0;
    return s;
  },
  fast(n = 1) {
    for (let i = 0; i < n; i++) {
      input.step(1 / 60);
      stepScene(1 / 60);
    }
    return true;
  },
  redraw() {
    screen.clear();
    scene.draw(screen.frame);
    if (trans) drawIris(screen.frame, trans, DARK);
    if (touchUI) drawTouchUI(screen.frame);
    debug.draw(screen.frame, scene.debugLines());
    view.present(screen.present());
    return true;
  },
};
