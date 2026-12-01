#!/usr/bin/env node
// 无浏览器的逻辑压测：只想回答一个问题——"跑久了会不会越来越慢 / 卡死"。
//
//   node tools/bench.mjs            默认 6000 步
//   node tools/bench.mjs 20000
//
// 只跑 update，不画。这样能干净地看出逻辑本身有没有退化（O(n²)、数组泄漏、缓存失效）。

import { createBattle } from "../src/scenes/battle.js";

const N = +(process.argv[2] ?? 6000);

const screen = { w: 320, h: 180, groundY: 150, clear() {}, present() {}, setBackdrop() {}, frame: { w: 320, h: 180, color: new Uint32Array(320 * 180), light: new Uint32Array(320 * 180) } };
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };

const scene = createBattle(screen, time);

// 一个"一直往前打"的假输入：追最近的怪，够近就砍
const input = {
  _held: new Set(),
  held: (a) => input._held.has(a),
  pressed: () => false,
  peek: () => false,
  take: (a) => {
    if (a !== "light") return false;
    if (input._cd <= 0) {
      input._cd = 16;
      return true;
    }
    return false;
  },
  // 这条之前写死成 0，导致假 AI 根本走不动，测出来的"卡关"是假象
  get axis() {
    return (input._held.has("right") ? 1 : 0) - (input._held.has("left") ? 1 : 0);
  },
  step() {},
  endFrame() {},
  _cd: 0,
};
scene.input = input;

const step = 1 / 60;
let worst = 0;
const buckets = [];

for (let i = 0; i < N; i++) {
  // 简易 AI：贴到最近敌人身边
  const p = scene.player.p;
  const alive = scene.enemies.filter((e) => !e.e.dead);
  if (alive.length) {
    const near = alive.reduce((a, b) => (Math.abs(b.e.x - p.x) < Math.abs(a.e.x - p.x) ? b : a));
    const d = near.e.x - p.x;
    if (Math.abs(d) > 24) {
      input._held.clear();
      input._held.add(d > 0 ? "right" : "left");
      p.face = d > 0 ? 1 : -1;
    } else {
      input._held.clear();
      p.face = d > 0 ? 1 : -1;
    }
  }
  input._cd -= 1;
  if (p.hp < p.maxHp) p.hp = p.maxHp; // 不死，专门压逻辑

  const t0 = performance.now();
  scene.update(step);
  const dt = performance.now() - t0;
  if (dt > worst) worst = dt;
  if (i % 500 === 0) buckets.push({ i, ms: +dt.toFixed(3), enemies: scene.enemies.length, floaters: scene.floaters?.length ?? -1 });
}

const total = buckets.reduce((a, b) => a + b.ms, 0);
console.log(`steps=${N}`);
console.log(`worst single step: ${worst.toFixed(3)} ms`);
console.log("samples:", JSON.stringify(buckets));
console.log(`enemies at end: ${scene.enemies.length} (alive ${scene.enemies.filter((e) => !e.e.dead).length})`);
console.log(`phase ${scene.phase} score ${scene.score}`);

