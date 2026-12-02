#!/usr/bin/env node
// 连"画"一起压测。
//
// 为什么需要这个：只跑 update 的压测看不出卡死，而这次的真实故障就发生在 draw 里
// （NaN 坐标让 pixelfx 的 line() 死循环）。所以性能/卡死回归必须包含绘制。
//
//   node tools/bench-draw.mjs          2000 帧
//   node tools/bench-draw.mjs 10000

import { createFrame, backdrop, composite } from "../vendor/pixelfx/src/core/index.js";
import { createBattle } from "../src/scenes/battle.js";
import { makeFakeInput, driveFakePlayer, tickFakeInput } from "./fake-ai.mjs";

const N = +(process.argv[2] ?? 2000);
const W = 320, H = 180;

const frame = createFrame(W, H);
const img = new Uint8ClampedArray(W * H * 4);
const bg = backdrop("ground", W, H, 150);
const screen = {
  w: W, h: H, groundY: 150, frame,
  clear() { frame.color.fill(0); frame.light.fill(0); },
  present() { composite(frame, img, bg); return img; },
  setBackdrop() {},
};
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };

const scene = createBattle(screen, time, "forge");
scene.input = makeFakeInput();
const p = scene.player.p;

let worst = 0;
let worstInfo = null;
let nanFloaters = 0;
const samples = [];

for (let i = 0; i < N; i++) {
  tickFakeInput(scene.input, p);
  driveFakePlayer(scene, scene.input);
  p.hp = p.maxHp; // 不死，专测性能

  const t0 = performance.now();
  scene.update(1 / 60);

  // 守护：任何特效坐标变成非有限数都立刻报出来（这正是上次卡死的成因）
  for (const f of scene.floaters) {
    if (!Number.isFinite(f.fx.options.x) || !Number.isFinite(f.fx.options.y)) nanFloaters++;
  }

  scene.draw(frame);
  screen.present();
  const dt = performance.now() - t0;

  if (dt > worst) {
    worst = dt;
    worstInfo = {
      frame: i,
      state: p.state,
      atkStep: p.attackStep?.id ?? null,
      enemies: scene.enemies.length,
      floaters: scene.floaters.length,
      wave: scene.wave.current,
    };
  }
  if (i % 250 === 0) samples.push(+dt.toFixed(2));
}

console.log(`frames ${N}`);
console.log(`worst frame: ${worst.toFixed(2)} ms  ${JSON.stringify(worstInfo)}`);
console.log(`floaters with non-finite coords: ${nanFloaters}`);
console.log(`samples: ${JSON.stringify(samples)}`);
if (nanFloaters > 0) {
  console.log("FAIL: a floater got NaN coordinates — this is the hang bug");
  process.exit(1);
}
