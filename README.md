# 闯关格斗（xiaoyouxi）

横版清关格斗小游戏。素材来自 [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)（MIT）：
244 个代码驱动的像素特效 + 一套 3D 骨架转像素的角色系统。

**当前状态：方案验证阶段（M0 前）。** 完整方案见 [docs/方案.md](docs/方案.md)。

## 快速看看

```bash
node tools/serve.mjs 5188      # 然后打开 http://127.0.0.1:5188/
```

会自动轮播几个"招式"，确认素材底子（角色骨骼 + 特效 + 命中定格）能不能用。
也可以直接双击 `index.html`（浏览器的 ES module 限制要求走 http，双击大概率被拦，建议用上面的命令）。

## 烘动作图

```bash
node tools/sheet.mjs melee/sword-slash --act   # output/sheet/melee-sword-slash.png
node tools/sheet.mjs ice/frost-nova --frames 12
```

只依赖 vendor 里的 pixelfx 源码，不需要装任何东西。

## 目录

```
docs/方案.md        完整方案（玩法、架构、里程碑、风险）
index.html          预览页
src/preview.js      预览用：直接把 pixelfx 的 act 跑起来
vendor/pixelfx/     原样 vendor 的 pixelfx（src/core + src/fx）
tools/serve.mjs     本地静态服务器
tools/sheet.mjs     动作联系表（自带 PNG 编码，无依赖）
```

## 许可

`vendor/pixelfx` 为 MIT，见 `vendor/pixelfx/LICENSE` 与 `NOTICE.md`。
注意：pixelfx 仓库里的 Patch Pixel 字体（`gallery/fonts`）不在 MIT 覆盖范围内，本项目没有引入，
UI 用 `src/core/font.js` 自带的点阵字。
