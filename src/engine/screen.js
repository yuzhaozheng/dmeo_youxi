// 屏幕：一个 320×180 的像素缓冲（color + light），画完再合成成一张 RGBA 位图交给平台。
//
// 为什么是两块缓冲：color 放不透明/抖动/半透明像素，light 放加法光。
// 火、雷、爆炸之所以"亮"，靠的是把光加到背景上，而不是画一层半透明白。
// 这是 pixelfx 的模型，我们整套沿用。

import { createFrame, clearFrame, composite, backdrop } from "../../vendor/pixelfx/src/core/index.js";

export function createScreen(w, h, groundY, bgKind, makeImage) {
  const frame = createFrame(w, h);
  const img = makeImage(w, h);
  const bg = backdrop(bgKind, w, h, groundY);

  return {
    w,
    h,
    groundY,
    frame,
    /** 清空两块缓冲（背景在合成时才垫上去，不写进 frame）。 */
    clear() {
      clearFrame(frame);
    },
    /** 合成：color 压到背景上，light 加法叠在上面。返回可以直接 putImageData 的图。 */
    present(lightK = 1) {
      composite(frame, img.data, bg, lightK);
      return img;
    },
    /** 换背景（M1 换关卡主题用）。 */
    setBackdrop(kind) {
      bg.set(backdrop(kind, w, h, groundY));
    },
    bg,
  };
}


