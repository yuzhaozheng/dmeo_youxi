#!/usr/bin/env node
// 无浏览器截图：跑到指定状态，把一帧写成 PNG。
//
//   node tools/shot.mjs boss          -> output/shot/boss.png
//   node tools/shot.mjs fight
//   node tools/shot.mjs boss --weapon hammer
//
// 用的是和游戏完全相同的场景/绘制代码，只是把帧缓冲直接输出成图，
// 所以看到的就是真实画面。方便在没有浏览器时确认视觉效果。

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

import { createFrame, backdrop, composite } from "../vendor/pixelfx/src/core/index.js";
import { createBattle } from "../src/scenes/battle.js";
import { nextWeapon } from "../src/game/weapons.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

// ---- PNG 编码（和 tools/sheet.mjs 同一套）
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
const crc32 = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--")) ?? "fight";
const wantWeapon = args.includes("--weapon") ? args[args.indexOf("--weapon") + 1] : null;
const W = 320, H = 180, GROUND = 150;

const frame = createFrame(W, H);
const img = new Uint8ClampedArray(W * H * 4);
const bg = backdrop("ground", W, H, GROUND);

const screen = {
  w: W, h: H, groundY: GROUND, frame,
  clear() { frame.color.fill(0); frame.light.fill(0); },
  present() { composite(frame, img, bg); return img; },
  setBackdrop() {},
};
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
if (wantWeapon) {
  while (p.weapon !== wantWeapon) p.weapon = nextWeapon(p.weapon);
}

// 简易 AI：追最近的敌人，够近就砍
// 注意：posed() 在姿态频繁变化时每帧要重新解算，所以这里步数要克制，
// 靠"跑很久"取景会很慢。boss 场景先用 probe-waves 量的经验值：约 6200 步。
let guard = 0;
const LIMIT = target === "boss" ? 9000 : 3000;
while (guard++ < LIMIT) {
  const targets = scene.enemies.filter((e) => !e.e.dead).map((e) => e.e);
  if (scene.boss && !scene.boss.e.dead) targets.push(scene.boss.e);
  if (targets.length) {
    const near = targets.reduce((a, b) => (Math.abs(b.x - p.x) < Math.abs(a.x - p.x) ? b : a));
    const d = near.x - p.x;
    input._held.clear();
    if (Math.abs(d) > 26) input._held.add(d > 0 ? "right" : "left");
    p.face = d > 0 ? 1 : -1;
    input._cd = 0;
  }
  if (p.hp < p.maxHp) p.hp = p.maxHp;
  scene.update(1 / 60);

  if (target === "boss" && scene.phase === "boss") break;
  if (target === "fight" && scene.enemies.filter((e) => !e.e.dead).length >= 2) break;
  if (target === "clear" && scene.phase === "win") break;
}
// boss 场景再往前推一点，让它进入战斗节奏（而不是刚登场站桩）
if (target === "boss" && scene.boss) {
  for (let i = 0; i < 120; i++) {
    p.hp = p.maxHp;
    scene.update(1 / 60);
  }
}

scene.draw(frame);
const out = screen.present();

const dist = join(ROOT, "output", "shot");
mkdirSync(dist, { recursive: true });
const file = join(dist, `${target}${wantWeapon ? "-" + wantWeapon : ""}.png`);
writeFileSync(file, encodePNG(W, H, out));
console.log(`-> ${file}   phase=${scene.phase} boss=${scene.boss ? scene.boss.e.hp : "-"} weapon=${p.weapon}`);
