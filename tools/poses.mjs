#!/usr/bin/env node
// 姿态试验台：把一组 pose 并排渲成一张图，方便调走路/待机/跳跃。
//   node tools/poses.mjs            -> 用 src/engine/pose.js 里的默认姿态
//   node tools/poses.mjs --run 8    -> 只看跑步，8 个采样

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

import { createFrame, posed, painterFor, backdrop } from "../vendor/pixelfx/src/core/index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

// ---- PNG（同 tools/sheet.mjs）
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
const only = args.includes("--run") ? "run" : args.includes("--idle") ? "idle" : args.includes("--jump") ? "jump" : "all";

const CELL = 44, CELL_H = 56, ZOOM = 3, PAD = 4, LABEL = 9;
const frame = createFrame(CELL, CELL_H);
const img = new Uint8ClampedArray(CELL * CELL_H * 4);

async function poseSet() {
  const { poseIdle, poseRun, poseJump, poseFall } = await import("../src/engine/pose.js");
  const sets = [];
  if (only === "all" || only === "idle") sets.push(["idle", Array.from({ length: 4 }, (_, i) => poseIdle(i * 0.25))]);
  if (only === "all" || only === "run") sets.push(["run", Array.from({ length: 8 }, (_, i) => poseRun(i * 0.125, 1))]);
  if (only === "all" || only === "jump") sets.push(["jump", [poseJump(0), poseFall(0), poseJump(0.2), poseFall(0.2)]]);
  return sets;
}

const sets = await poseSet();
const cols = Math.max(...sets.map(([, l]) => l.length));
const rows = sets.length;
const CW = CELL * ZOOM, CH = (CELL_H + LABEL) * ZOOM;
const outW = cols * CW + (cols + 1) * PAD;
const outH = rows * CH + (rows + 1) * PAD;
const out = new Uint8ClampedArray(outW * outH * 4);
const bg = backdrop("ground", CELL, CELL_H, CELL_H - 6);

for (let r = 0; r < rows; r++) {
  const [name, list] = sets[r];
  for (let c = 0; c < list.length; c++) {
    frame.color.set(bg);
    frame.light.fill(0);
    const pose = list[c];
    const res = posed(pose);
    const bx = Math.round(CELL / 2), by = CELL_H - 6;
    for (let i = 0; i < res.n; i++) {
      const x = bx + res.xs[i], y = by + res.ys[i];
      if (x < 0 || y < 0 || x >= CELL || y >= CELL_H) continue;
      frame.color[y * CELL + x] = res.color[i];
    }
    painterFor(frame).place(0, 0).text(`${name}${c}`, 2, CELL_H - 8, 0xffffffff, { font: "mini" });
    // 直接读 color 转 RGBA（不 composite，保持原色）
    for (let i = 0; i < CELL * CELL_H; i++) {
      const v = frame.color[i];
      img[i * 4] = v & 255; img[i * 4 + 1] = (v >>> 8) & 255; img[i * 4 + 2] = (v >>> 16) & 255; img[i * 4 + 3] = 255;
    }
    const ox = c * CW + (c + 1) * PAD, oy = r * CH + (r + 1) * PAD;
    for (let y = 0; y < CH; y++) {
      const sy = (y / ZOOM) | 0;
      for (let x = 0; x < CW; x++) {
        const sx = (x / ZOOM) | 0;
        const si = (sy * CELL + sx) * 4, di = ((oy + y) * outW + ox + x) * 4;
        out[di] = img[si]; out[di + 1] = img[si + 1]; out[di + 2] = img[si + 2]; out[di + 3] = 255;
      }
    }
  }
}

const dist = join(ROOT, "output", "poses");
mkdirSync(dist, { recursive: true });
const file = join(dist, `${only}.png`);
writeFileSync(file, encodePNG(outW, outH, out));
console.log(`-> ${file}  ${outW}x${outH}`);
