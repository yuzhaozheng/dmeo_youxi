#!/usr/bin/env node
// 断言同屏活敌永远不超过 2（用户明确要求），并报告整局的最大值。
import { createBattle } from "../src/scenes/battle.js";

const screen = { w: 320, h: 180, groundY: 150, clear() {}, present() {}, setBackdrop() {}, frame: { w: 320, h: 180, color: new Uint32Array(320 * 180), light: new Uint32Array(320 * 180) } };
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };

const input = {
  _held: new Set(),
  held: (a) => input._held.has(a),
  pressed: () => false,
  peek: () => false,
  take: (a) => (a === "light" && input._cd-- <= 0 ? ((input._cd = 16), true) : false),
  get axis() { return (input._held.has("right") ? 1 : 0) - (input._held.has("left") ? 1 : 0); },
  step() {},
  endFrame() {},
  _cd: 0,
};

let worst = 0;
let worstAt = -1;
let totalSpawns = 0;

for (let trial = 0; trial < 3; trial++) {
  const scene = createBattle(screen, time);
  scene.input = input;
  const p = scene.player.p;
  let prevIds = new Set();

  for (let i = 0; i < 12000; i++) {
    const targets = scene.enemies.filter((e) => !e.e.dead).map((e) => e.e);
    if (scene.boss && !scene.boss.e.dead) targets.push(scene.boss.e);
    if (targets.length) {
      const near = targets.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
      const d = near.x - p.x;
      input._held.clear();
      if (Math.abs(d) > 26) input._held.add(d > 0 ? "right" : "left");
      p.face = d > 0 ? 1 : -1;
      input._cd = 0;
    } else {
      input._held.clear();
    }
    p.hp = p.maxHp;
    scene.update(1 / 60);

    const alive = scene.enemies.filter((e) => !e.e.dead).length;
    if (alive > worst) {
      worst = alive;
      worstAt = i;
    }
    for (const e of scene.enemies) {
      if (!prevIds.has(e)) {
        prevIds.add(e);
        totalSpawns++;
      }
    }
    if (scene.phase === "allclear") break;
  }
  input._cd = 0;
}

console.log(`max alive at once: ${worst}  (at step ${worstAt})`);
console.log(`total spawned across 3 trials: ${totalSpawns}`);
console.log(worst <= 2 ? "PASS: never more than 2 alive" : `FAIL: saw ${worst} alive`);
