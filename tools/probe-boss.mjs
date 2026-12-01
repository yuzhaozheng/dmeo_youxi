#!/usr/bin/env node
// 只测 Boss 战：给玩家满血直接进 Boss，看能不能打赢、掉了多少血。
import { createBattle } from "../src/scenes/battle.js";
import { makeFakeInput, driveFakePlayer, tickFakeInput } from "./fake-ai.mjs";

const screen = { w: 320, h: 180, groundY: 150, clear() {}, present() {}, setBackdrop() {}, frame: { w: 320, h: 180, color: new Uint32Array(320 * 180), light: new Uint32Array(320 * 180) } };
const time = { clock: 0, frozen: false, hitstop() {}, get shake() { return [0, 0]; } };

// 跳过波次：直接把 runner 推到最后一波并清场
function jumpToBoss(scene) {
  const p = scene.player.p;
  let guard = 0;
  while (guard++ < 40000) {
    if (scene.phase === "boss") return true;
    // 用无敌把波次快进过去
    p.hp = p.maxHp;
    const input = scene.input;
    tickFakeInput(input, p);
    driveFakePlayer(scene, input);
    scene.update(1 / 60);
  }
  return false;
}

for (const style of ["naive", "careful", "expert"]) {
  const scene = createBattle(screen, time, "forge");
  const input = makeFakeInput();
  scene.input = input;
  const p = scene.player.p;
  if (!jumpToBoss(scene)) {
    console.log(`${style}: never reached boss`);
    continue;
  }
  p.hp = p.maxHp; // 满血进 Boss，单测 Boss 难度
  let lastHp = p.hp;
  let hits = 0;
  let secs = 0;
  for (let i = 0; i < 180 * 60; i++) {
    tickFakeInput(input, p);
    driveFakePlayer(scene, input, style);
    scene.update(1 / 60);
    if (p.hp < lastHp) hits++;
    lastHp = p.hp;
    if (p.hp <= 0) {
      secs = i / 60;
      break;
    }
    if (scene.phase === "win") {
      secs = i / 60;
      break;
    }
  }
  const bossHp = scene.boss?.e.hp ?? 0;
  console.log(`${style.padEnd(8)} ${p.hp > 0 ? "WIN " : "LOSE"}  ${secs.toFixed(0)}s  playerHp ${p.hp}  bossHp ${bossHp}  hits taken ${hits}  bossPhase ${scene.boss?.phaseName}`);
}

