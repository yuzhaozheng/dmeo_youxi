#!/usr/bin/env node
// 三种玩家水平各跑一遍，看关卡对谁友好。
//
//   node tools/difficulty.mjs            三关 × 三种打法 × 2 次
//   node tools/difficulty.mjs forge 3    只跑熔炉
//
// naive  = 走上去连砍，完全不躲（最像第一次玩的人）
// careful= 看到起手就后撤
// expert = 看到起手就冲刺吃无敌帧

import { createBattle } from "../src/scenes/battle.js";
import { LEVELS } from "../src/game/levels.js";
import { makeFakeInput, driveFakePlayer, tickFakeInput } from "./fake-ai.mjs";

const argLevel = process.argv[2] && !process.argv[2].startsWith("-") ? process.argv[2] : null;
const trials = +(process.argv[3] ?? 2);

const screen = { w: 320, h: 180, groundY: 150, clear() {}, present() {}, setBackdrop() {}, frame: { w: 320, h: 180, color: new Uint32Array(320 * 180), light: new Uint32Array(320 * 180) } };
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };

function run(levelId, style, limitSec = 240) {
  const scene = createBattle(screen, time, levelId);
  const input = makeFakeInput();
  scene.input = input;
  const p = scene.player.p;
  let minHp = p.maxHp;
  let lastHp = p.hp;
  let hits = 0;

  for (let i = 0; i < limitSec * 60; i++) {
    tickFakeInput(input, p);
    driveFakePlayer(scene, input, style);
    scene.update(1 / 60);
    if (p.hp < lastHp) hits++;
    lastHp = p.hp;
    if (p.hp < minHp) minHp = p.hp;
    if (p.hp <= 0) return { ok: false, died: true, sec: i / 60, minHp, hits, wave: scene.wave.current };
    if (scene.phase === "win") return { ok: true, sec: i / 60, minHp, hits, wave: scene.wave.current };
  }
  return { ok: false, timeout: true, sec: limitSec, minHp, hits, wave: scene.wave.current };
}

const list = argLevel ? LEVELS.filter((l) => l.id === argLevel) : LEVELS;
for (const lv of list) {
  for (const style of ["naive", "careful", "expert"]) {
    const rows = [];
    for (let i = 0; i < trials; i++) rows.push(run(lv.id, style));
    const ok = rows.filter((r) => r.ok).length;
    const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
    const tag = ok === rows.length ? "CLEAR" : rows.some((r) => r.died) ? "DIED " : "TIMEOUT";
    console.log(
      `${lv.id.padEnd(6)} ${style.padEnd(7)} ${tag} ${ok}/${trials}  time ${avg("sec").toFixed(0).padStart(3)}s  lowHp ${avg("minHp").toFixed(0).padStart(3)}  hits ${avg("hits").toFixed(0).padStart(2)}  wave ${rows.map((r) => r.wave).join(",")}`,
    );
  }
}

