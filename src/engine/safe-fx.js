// 安全工厂：给 pixelfx 的 createFx 套一层坐标校验。
//
// 为什么必须有这一层：pixelfx 内部的 painter.line() 是
//   for (;;) { ... if (sx === ex && sy === ey) break; ... }
// 只要坐标里有 NaN，这个相等判断永远不成立 —— 不是"画得慢"，是**真死循环**，
// 整个页面直接卡死（用户截图里那个"页面无响应"就是这个）。
//
// 所以任何进入 pixelfx 的坐标都必须在边界上就保证是有限数，宁可退回默认值，
// 也不要把 NaN 放进去。

import { createFx as rawCreateFx } from "../../vendor/pixelfx/src/core/index.js";

const finite = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** 兜底包装：x/y 非法就退回 0，其余选项原样透传。 */
export function createFx(mod, opts = {}) {
  const safe = { ...opts };
  safe.x = finite(opts.x, 0);
  safe.y = finite(opts.y, 0);
  if (opts.angle !== undefined) safe.angle = finite(opts.angle, 0);
  return rawCreateFx(mod, safe);
}

export { finite };
