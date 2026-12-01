// 转场：一圈收拢/张开的圆形遮罩（iris）。
//
// 自己实现而不是用 pixelfx 的 transitions/iris —— 那个是"画满一屏的特效"，
// 我们要的是"遮住整个画面"的遮罩，语义不同，自己写反而更短更可控。

/** 开始一次收拢：从全开收到中心一点，然后进入目标场景。 */
export function beginIris(w, h) {
  return { w, h, t: 0, dur: 0.42, cx: w / 2, cy: h / 2, from: Math.hypot(w, h) / 2, to: 0, closing: true };
}

/** 张开：从中心一点铺满。 */
export function beginOpen(w, h) {
  return { w, h, t: 0, dur: 0.42, cx: w / 2, cy: h / 2, from: 0, to: Math.hypot(w, h) / 2, closing: false };
}

export function irisDone(tr) {
  return !tr || tr.t >= tr.dur;
}

export function stepIris(tr, dt) {
  if (!tr) return;
  tr.t = Math.min(tr.dur, tr.t + dt);
}

/** 把遮罩画进帧缓冲：圆外涂黑。 */
export function drawIris(frame, tr, black) {
  if (!tr) return;
  const u = tr.t / tr.dur;
  const e = tr.closing ? u * u : 1 - (1 - u) * (1 - u);
  const r = tr.from + (tr.to - tr.from) * e;
  const W = frame.w, H = frame.h, C = frame.color;
  const r2 = r * r;
  for (let y = 0; y < H; y++) {
    const dy = y - tr.cy;
    const dy2 = dy * dy;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const dx = x - tr.cx;
      if (dx * dx + dy2 > r2) C[row + x] = black;
    }
  }
}
