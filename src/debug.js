// 调试浮层：直接写进像素缓冲，用 core 自带的点阵字，不依赖 DOM。F1 开关。
//
// 注意 FPS 要按"真实渲染帧"统计，不能用逻辑步数——定步长下逻辑步恒为 60，
// 那样测出来永远是 60，看不出掉帧。

// 注意路径是 ../vendor（src/ 下一层就是项目根），不是 ../../vendor。
// 写错成 ../../ 时浏览器会把 URL 回卷到根目录 /vendor 恰好还能跑，但 Node / esbuild 会直接报错。
import { painterFor } from "../vendor/pixelfx/src/core/index.js";
import { hex } from "../vendor/pixelfx/src/core/color.js";

const FG = hex("#c8ffd0");
const DIM = hex("#5c8f6a");
const WARN = hex("#ff8a4a");

export function createDebug(startVisible = false) {
  let fps = 60;
  let ms = 0;
  let acc = 0;
  let frames = 0;
  let drawMs = 0;
  let visible = startVisible;

  return {
    toggle() {
      visible = !visible;
    },
    get visible() {
      return visible;
    },
    /** 每渲染帧调一次。dt 是真实帧间隔（秒），cost 是本帧渲染耗时（毫秒，可选）。 */
    tick(realDt, cost = 0) {
      acc += realDt;
      frames += 1;
      drawMs += cost;
      if (acc >= 0.25) {
        fps = Math.round(frames / acc);
        ms = (acc / frames) * 1000;
        drawMs = drawMs / frames;
        acc = 0;
        frames = 0;
      }
    },
    draw(frame, lines) {
      if (!visible) return;
      const p = painterFor(frame).place(0, 0, false, 0);
      p.lightK = 1;
      p.layer = "front";
      const all = [`FPS ${fps} ${ms.toFixed(1)}MS`, ...lines];
      const top = frame.h - 3 - all.length * 7;
      all.forEach((s, i) => {
        const c = i === 0 ? (fps >= 55 ? FG : WARN) : DIM;
        p.text(s, 3, top + i * 7, c, { font: "mini", outline: 0xff000000 });
      });
    },
  };
}
