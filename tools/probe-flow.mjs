#!/usr/bin/env node
// 通关模拟：跑很久，报告能不能走到 Boss、能不能打死、能不能进下一关。
// 只验证流程通不通，不代表真实难度（假输入是个"完美玩家"）。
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
  get axis() {
    return (input._held.has("right") ? 1 : 0) - (input._held.has("left") ? 1 : 0);
  },
  step() {},
  endFrame() {},
  _cd: 0,
};
scene.input = input;

const marks = [];
let lastPhase = "";
let lastLevel = "";

for (let i = 0; i < 120000; i++) {
  const p = scene.player.p;
  const targets = [...scene.enemies.filter((e) => !e.e.dead).map((e) => e.e)];
  if (scene.boss && !scene.boss.e.dead) targets.push(scene.boss.e);
  if (targets.length) {
    const near = targets.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
    const d = near.x - p.x;
    input._held.clear();
    if (Math.abs(d) > 22) input._held.add(d > 0 ? "right" : "left");
    p.face = d > 0 ? 1 : -1;
  }
  if (p.hp < p.maxHp) p.hp = p.maxHp; // 打不死，专测流程
  scene.update(1 / 60);

  const key = `${scene.level.id}|${scene.phase}`;
  if (key !== lastLevel) {
    if (lastLevel) marks.push({ step: i, sec: +(i / 60).toFixed(1), from: lastLevel, to: key, wave: scene.wave });
    lastLevel = key;
  }
  if (scene.phase === "allclear") break;
}

console.log("marks:", JSON.stringify(marks, null, 0));
const p = scene.player.p;
console.log("final:", { level: scene.level.id, phase: scene.phase, score: scene.score, bossHp: scene.boss?.e.hp, php: p.hp });

