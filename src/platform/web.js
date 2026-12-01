// 平台层（浏览器）。整个项目里唯一碰 document / window / localStorage 的地方。
// 换成微信小游戏时，只需要另写一个同样接口的 wx.js，游戏逻辑一行都不用改。

/** 建一块画布挂到页面上，返回 { el, present(img), shake(x, y) }。img 是 w×h 的 ImageData。 */
export function makeCanvas(w, h, mount) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  el.className = "game";
  mount.appendChild(el);
  const ctx = el.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;
  return {
    el,
    present(img) {
      ctx.putImageData(img, 0, 0);
    },
    /** 抖动用 CSS 位移，不重画像素：把整块画布挪几个像素，零成本。 */
    shake(x, y, scale) {
      el.style.transform = x || y ? `translate(${x * scale}px, ${y * scale}px)` : "";
    },
  };
}

/** 一张 w×h 的像素图（合成结果）。浏览器里就是 ImageData。 */
export function makeImage(w, h) {
  return new ImageData(w, h);
}

export const raf = (cb) => requestAnimationFrame(cb);
export const now = () => performance.now();

/** 键盘：返回按下的物理键集合，以及一组的原始事件钩子。 */
export function keys() {
  const down = new Set();
  const norm = (e) => {
    const k = e.key.toLowerCase();
    return k === " " ? "space" : k;
  };
  const onDown = [];
  const onUp = [];
  addEventListener("keydown", (e) => {
    const k = norm(e);
    if (!k) return;
    if (!down.has(k)) down.add(k);
    e.preventDefault();
    for (const f of onDown) f(k);
  });
  addEventListener("keyup", (e) => {
    const k = norm(e);
    down.delete(k);
    e.preventDefault();
    for (const f of onUp) f(k);
  });
  // 切走窗口时松开全部键，免得回来还按着
  addEventListener("blur", () => down.clear());
  return {
    down,
    onDown: (f) => onDown.push(f),
    onUp: (f) => onUp.push(f),
  };
}

export const storage = {
  get(k, d = null) {
    try {
      const v = localStorage.getItem("xyx:" + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("xyx:" + k, JSON.stringify(v));
    } catch {
      /* 隐私模式忽略 */
    }
  },
};

/** 页面尺寸 → 整数缩放倍数，保证像素不发虚。 */
export function fitScale(w, h, maxW, maxH) {
  return Math.max(1, Math.floor(Math.min(maxW / w, maxH / h)));
}
