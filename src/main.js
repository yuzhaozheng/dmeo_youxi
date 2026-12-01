// 启动 + 主循环。
//
// 一帧的顺序：读输入 → 推进逻辑（定步长，可能多步）→ 清屏 → 画 → 合成 → 上屏。
// 抖动用 CSS 位移整块画布，不重画像素。

import { makeCanvas, makeImage, keys, raf, now, fitScale } from "./platform/web.js";
import { createScreen } from "./engine/screen.js";
import { createTime } from "./engine/time.js";
import { createInput } from "./engine/input.js";
import { createBattle } from "./scenes/battle.js";
import { createDebug } from "./debug.js";

const W = 320;
const H = 180;
const GROUND = 150;
const SCALE = 3;

const mount = document.getElementById("stage");
const view = makeCanvas(W, H, mount);
const screen = createScreen(W, H, GROUND, "ground", makeImage);
const time = createTime();
const input = createInput(keys());
const debug = createDebug();

const scene = createBattle(screen, time);
scene.input = input;

// 画布按整数倍放大，剩下的空间留给页面
function layout() {
  const maxW = window.innerWidth - 32;
  const maxH = window.innerHeight - 88;
  const k = fitScale(W, H, maxW, maxH);
  view.el.style.width = W * k + "px";
  view.el.style.height = H * k + "px";
  view.scale = k;
}
layout();
addEventListener("resize", layout);

addEventListener("keydown", (e) => {
  if (e.key === "F1") debug.toggle();
});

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
    scene.update(dt);
  });
  // 只有真的走过逻辑步才清"按下沿"；一帧没走逻辑步就留着，否则快速点按会被吞掉
  if (steps > 0) input.endFrame();

  screen.clear();
  scene.draw(screen.frame);
  debug.draw(screen.frame, scene.debugLines());

  const img = screen.present();
  const [sx, sy] = time.shake;
  view.shake(sx, sy, view.scale);
  view.present(img);
  // FPS 按真实渲染帧算，顺便记一下本帧渲染耗时
  debug.tick(realDt, performance.now() - t0);
  return steps;
}

let paused = false;
raf(frame);

// 调试入口：控制台里能看状态、暂停后单步推进（自动化截图 / 录屏用）
globalThis.__xyx = {
  screen,
  time,
  input,
  scene,
  debug,
  view,
  pause(v = true) {
    paused = v;
  },
  /** 手动推进 n 个 1/60 秒的步，并重画。 */
  step(n = 1) {
    let s = 0;
    for (let i = 0; i < n; i++) s += tick(1 / 60) > 0 ? 1 : 0;
    return s;
  },
  /** 直接推 n 步但不重画（快进用）。 */
  fast(n = 1) {
    for (let i = 0; i < n; i++) {
      input.step(1 / 60);
      scene.update(1 / 60);
    }
    return true;
  },
  redraw() {
    screen.clear();
    scene.draw(screen.frame);
    debug.draw(screen.frame, scene.debugLines());
    view.present(screen.present());
    return true;
  },
};
