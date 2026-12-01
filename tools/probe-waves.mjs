#!/usr/bin/env node
// 打印波次推进过程，用来确认"每波 2 个、清完才刷"的节奏对不对。
import { createBattle } from "../src/scenes/battle.js";

const screen = { w: 320, h: 180, groundY: 150, clear() {}, present() {}, setBackdrop() {}, frame: { w: 320, h: 180, color: new Uint32Array(320 * 180), light: new Uint32Array(320 * 180) } };
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };
const scene = createBattle(screen, time);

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
scene.input = input;

const p = scene.player.p;
let last = "";

for (let i = 0; i < 8000; i++) {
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
  const k = `${scene.wave.current}/${scene.phase}/alive${alive}`;
  if (k !== last) {
    console.log(`step ${String(i).padStart(5)}  ${(i / 60).toFixed(1)}s  wave ${scene.wave.current}/${scene.wave.total}  phase ${scene.phase}  alive ${alive}  px ${p.x.toFixed(0)}`);
    last = k;
  }
  if (scene.phase === "boss") {
    console.log("-> BOSS reached");
    break;
  }
}
console.log("end:", scene.phase, "wave", scene.wave, "score", scene.score);
