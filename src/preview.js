// 方案预览：把 vendored pixelfx 的 act（动作）直接跑起来，确认素材底子。
// 用途只有一个 —— 让你在拍板前先看见"这套骨架 + 特效"到底长什么样。

import { createFrame, clearFrame, createAct, composite, backdrop } from "../vendor/pixelfx/src/core/index.js";
import * as slash from "../vendor/pixelfx/src/fx/melee/sword-slash.js";
import * as cleave from "../vendor/pixelfx/src/fx/melee/heavy-cleave.js";
import * as upper from "../vendor/pixelfx/src/fx/melee/uppercut.js";
import * as fireball from "../vendor/pixelfx/src/fx/moves/fireball-throw.js";
import * as frostNova from "../vendor/pixelfx/src/fx/ice/frost-nova.js";
import * as lightning from "../vendor/pixelfx/src/fx/lightning/lightning-strike.js";

const W = 320, H = 180, GROUND = 150;
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
canvas.style.width = W * 3 + "px";
canvas.style.height = H * 3 + "px";

const frame = createFrame(W, H);
const img = new ImageData(W, H);
const bg = backdrop("ground", W, H, GROUND);

const MOVES = [
  { id: "slash", mod: slash, name: "轻攻击 三连第一段" },
  { id: "upper", mod: upper, name: "上挑（浮空起手）" },
  { id: "cleave", mod: cleave, name: "重攻击 双手劈" },
  { id: "fireball", mod: fireball, name: "必杀 火球" },
  { id: "frost", mod: frostNova, name: "必杀 冰霜新星" },
  { id: "bolt", mod: lightning, name: "必杀 落雷" },
];

let act = null, idx = 0;
const label = document.getElementById("label");

function start(i) {
  idx = i;
  // 角色和特效共用同一个脚下原点，别分开设，否则特效会飘到人物旁边
  act = createAct(MOVES[i].mod, { x: W / 2 - 46, y: GROUND, flip: false, seed: 1 });
  label.textContent = MOVES[i].name;
}

let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (act) {
    act.update(dt);
    if (act.done()) start((idx + 1) % MOVES.length);
  }
  clearFrame(frame);
  frame.color.set(bg);
  if (act) act.draw(frame);
  composite(frame, img.data, bg);
  ctx.putImageData(img, 0, 0);
  requestAnimationFrame(tick);
}

start(0);
requestAnimationFrame(tick);
