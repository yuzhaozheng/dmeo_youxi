#!/usr/bin/env node
// 打包成单文件，验证 tree-shaking 效果和包体大小。
//   node tools/build.mjs
//
// 产物在 dist/：一个 index.html + 一个 app.js（无外部依赖，可直接丢静态托管）。

import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "dist");

mkdirSync(OUT, { recursive: true });

const res = await build({
  entryPoints: [join(ROOT, "src", "main.js")],
  bundle: true,
  format: "esm",
  minify: true,
  outfile: join(OUT, "app.js"),
  legalComments: "none",
  target: ["es2020"],
});

// 把 index.html 里的 module 引用改成打包后的 app.js
let html = readFileSync(join(ROOT, "index.html"), "utf8");
html = html.replace('<script type="module" src="src/main.js"></script>', '<script type="module" src="app.js"></script>');
writeFileSync(join(OUT, "index.html"), html);

const kb = (f) => (statSync(f).size / 1024).toFixed(1);
console.log(`dist/app.js   ${kb(join(OUT, "app.js"))} KB`);
console.log(`dist/index.html ${kb(join(OUT, "index.html"))} KB`);
console.log(`errors: ${res.errors.length}, warnings: ${res.warnings.length}`);
