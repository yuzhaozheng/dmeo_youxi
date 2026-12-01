#!/usr/bin/env node
// 从 vendored pixelfx 直接烘一张动作联系表（contact sheet），确认素材能在本项目里跑。
//
//   node tools/sheet.mjs melee/sword-slash            -> output/sheet/melee-sword-slash.png
//   node tools/sheet.mjs ice/frost-nova --frames 8    -> 指定采样帧数
//
// 这里刻意不 import pixelfx 自带的 tools/lib，只有一个 PNG 编码器 + 十行合成代码，
// 保证"素材 + 我们自己的引擎"这条链是独立的，方便以后换渲染后端。

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

import { createFrame, clearFrame, createFx, createAct, composite, backdrop } from "../vendor/pixelfx/src/core/index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

// ---- 最小 PNG 编码（RGBA8）
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c;
}
const crc32 = (b) => {
  let c = -1;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer ?? rgba, (rgba.byteOffset ?? 0) + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- 参数
const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith("--"));
const flag = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
if (!id) {
  console.error("usage: node tools/sheet.mjs <category/name> [--frames N] [--zoom N] [--bg ground|dark|sky] [--act]");
  process.exit(1);
}
const nFrames = +flag("frames", 8);
const zoom = +flag("zoom", 3);
const bgKind = flag("bg", "ground");
const useAct = args.includes("--act");

// ---- 载入效果
const mod = await import(`../vendor/pixelfx/src/fx/${id}.js`);
const meta = mod.meta ?? {};
const [mw, mh] = meta.size ?? [160, 120];
const [ox, oy] = meta.origin ?? [mw / 2, mh];
const W = Math.ceil(mw), H = Math.ceil(mh), GROUND = H - 8;

const frame = createFrame(W, H);
const img = new Uint8ClampedArray(W * H * 4);
const bg = backdrop(bgKind, W, H, GROUND);

// 整段时长：act 会比特效本身长（含起手/收招），用 actSpan 算
const { actSpan } = await import("../vendor/pixelfx/src/core/index.js");
const span = useAct || mod.act ? actSpan(mod) : { from: 0, to: meta.duration ?? 1 };
const total = span.to - span.from;

const inst = useAct || mod.act
  ? createAct(mod, { x: ox, y: oy, seed: 1 })
  : createFx(mod, { x: ox, y: oy, seed: 1 });

// ---- 采样并拼图
const cols = Math.min(nFrames, 4);
const rows = Math.ceil(nFrames / cols);
const pad = 6;
const TW = W * zoom, TH = H * zoom;
const outW = cols * TW + (cols + 1) * pad;
const outH = rows * TH + (rows + 1) * pad;
const out = new Uint8ClampedArray(outW * outH * 4).fill(0);
for (let i = 3; i < out.length; i += 4) out[i] = 255;
for (let i = 0; i < out.length; i += 4) { out[i] = 10; out[i + 1] = 9; out[i + 2] = 16; }

const step = total / nFrames;
for (let f = 0; f < nFrames; f++) {
  // 一次性推进到目标时刻
  let t = 0;
  const target = span.from + step * f;
  while (t < target) {
    const dt = Math.min(1 / 120, target - t);
    inst.update(dt);
    t += dt;
  }
  clearFrame(frame);
  frame.color.set(bg);
  if (inst.draw) useAct || mod.act ? inst.draw(frame) : inst.draw(frame, "front");

  composite(frame, img, bg);
  const cx = (f % cols) * (TW + pad) + pad;
  const cy = Math.floor(f / cols) * (TH + pad) + pad;
  for (let y = 0; y < TH; y++) {
    const sy = (y / zoom) | 0;
    for (let x = 0; x < TW; x++) {
      const sx = (x / zoom) | 0;
      const si = (sy * W + sx) * 4;
      const di = ((cy + y) * outW + cx + x) * 4;
      out[di] = img[si];
      out[di + 1] = img[si + 1];
      out[di + 2] = img[si + 2];
      out[di + 3] = 255;
    }
  }
}

const dist = join(ROOT, "output", "sheet");
mkdirSync(dist, { recursive: true });
const file = join(dist, id.replace("/", "-") + ".png");
writeFileSync(file, encodePNG(outW, outH, out));
console.log(`${id}  ${nFrames} 帧  ${outW}x${outH}  ->  ${file}`);
