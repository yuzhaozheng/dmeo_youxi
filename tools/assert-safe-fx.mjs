#!/usr/bin/env node
// 回归测试：任何非法坐标都不能让 pixelfx 死循环。
//
// 背景：pixelfx 的 painter.line() 是
//   for (;;) { ... if (sx === ex && sy === ey) break; ... }
// 坐标一旦是 NaN，这个相等判断永远不成立 —— 页面直接"无响应"（用户报的就是这个）。
// 所以 src/engine/safe-fx.js 在边界上把非法坐标退回 0。
//
// 这个脚本用子进程 + 超时来断言：真的死循环会超时，不会把 CI 一起挂死。

import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";

mkdirSync("output", { recursive: true });

const CASES = [
  ["NaN x/y", "{ x: NaN, y: NaN }"],
  ["undefined x", "{}"],
  ["Infinity", "{ x: Infinity, y: -Infinity }"],
  ["NaN angle", "{ x: 100, y: 100, angle: NaN }"],
  ["NaN in pickup", "{ x: NaN, y: NaN, seed: 1 }"],
];

const body = `
import { createFrame, createFx as rawCreateFx } from "../vendor/pixelfx/src/core/index.js";
import { createFx } from "../src/engine/safe-fx.js";
import * as R from "../src/fx/registry.js";
const f = createFrame(320, 180);
const mods = [R.hitSpark, R.damageNumber, R.coinSpin, R.heartPickup, R.slash];
const cases = ${JSON.stringify(CASES.map(([l, o]) => [l, o]))};
const out = [];
for (const [label, optStr] of cases) {
  for (const mod of mods) {
    const opts = eval("(" + optStr + ")");
    const fx = createFx(mod, { seed: 3, ...opts });
    fx.update(1/60);
    fx.draw(f, "front");
    const x = fx.options.x, y = fx.options.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(label + " left NaN coords");
  }
  out.push(label);
}
console.log("ALL " + out.length + " cases survived");
`;

writeFileSync("output/safefx-run.mjs", body);

const p = spawn(process.execPath, ["output/safefx-run.mjs"], { stdio: ["ignore", "pipe", "pipe"] });
let out = "";
p.stdout.on("data", (d) => (out += d));
p.stderr.on("data", (d) => (out += d));

const timer = setTimeout(() => {
  p.kill();
  console.log("FAIL: infinite loop — a NaN coordinate reached pixelfx");
  console.log(out.trim());
  rmSync("output/safefx-run.mjs", { force: true });
  process.exit(1);
}, 8000);

p.on("exit", (code) => {
  clearTimeout(timer);
  rmSync("output/safefx-run.mjs", { force: true });
  if (code === 0 && out.includes("survived")) {
    console.log(`PASS: ${CASES.length} bad-coordinate cases x 5 effects, no hang`);
    console.log(out.trim());
  } else {
    console.log("FAIL: child exited", code);
    console.log(out.trim());
    process.exit(1);
  }
});
