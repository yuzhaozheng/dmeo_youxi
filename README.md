# 闯关格斗（xiaoyouxi）

横版清关格斗小游戏。素材来自 [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)（MIT）：
244 个代码驱动的像素特效 + 一套 3D 骨架转像素的角色系统。

**当前状态：M3 完成** —— 3 关 + 三阶段 Boss、4 种武器、音效、存档、拾取、触屏，能从头打到 ALL CLEAR。

## 玩

```bash
node tools/serve.mjs 5188      # 然后打开 http://127.0.0.1:5188/
node tools/build.mjs           # 打包成单文件 dist/（145KB）
```

必须走 http（ES module 限制），双击 html 会被浏览器拦。

| 键 | 动作 |
|---|---|
| `A` / `D` | 移动 |
| `K` | 跳 |
| `J` | 攻击（连按出连招，每把武器一套） |
| `U` | 特殊技（每把武器不同，有冷却） |
| `Q` | 切换武器（剑 / 枪 / 锤 / 匕首） |
| `L` | 冲刺（0.18s 无敌） |
| `I` | 格挡（按住，减伤 80%） |
| `M` | 静音 |
| `F1` | 调试浮层 |
| `ESC` | 从战斗回标题 |

触屏设备会自动显示虚拟摇杆 + 四键（判定用 `pointer: coarse`，桌面不会误显示）。

素材预览（pixelfx 原始 act 自动轮播）在 `preview.html`。

![标题 / 选关](docs/assets/m3-title.png)

![战斗](docs/assets/m1-fight.png)

![拾取物](docs/assets/m3-pickups.png)

![Boss 战](docs/assets/m3-boss.png)

## 做对了什么

- **角色是算出来的，不是画的。** `poseAt()` 取动作数据 → `posed()` 解算成像素 → 自己写物理。
  没有一张角色贴图，主角/杂兵全靠十几个关节点摆出来。
- **打击感直接搬 pixelfx 调好的数。** `act.hits[].stop/shake/amp/push` 就是命中定格、抖屏、击退，
  原作已经把这几组数值调到能看了，不用自己调。
- **同色系换色区分兵种。** `src/game/tint.js` 按亮度把灰皮人映射到另一条色带，
  明暗关系保留（体积感不丢），只换色相——这是像素游戏最常用的换色套路。
- **帧缓冲 + 加法光。** 火、雷这些"亮"是靠 light 缓冲加到背景上，不是画半透明白。

## 目录

```
index.html            游戏入口
preview.html          素材预览（pixelfx 原始 act 轮播）
src/main.js           启动 + 主循环 + 场景切换（定步长 + hitstop + 抖屏）
src/platform/web.js   平台层：canvas / 键盘 / localStorage
src/platform/audio.js 音效（WebAudio 现场合成，零音频文件）
src/platform/save.js  存档（进度 / 最高分 / 静音）
src/platform/touch.js 触屏：虚拟摇杆 + 四键
src/engine/           引擎：screen / time / input / pose / act / transition
src/game/             玩法：player / enemy / boss / combat / waves / levels / weapons / pickups / tint
src/scenes/title.js   标题 + 选关
src/scenes/battle.js  战斗场景 + HUD + 关卡推进
src/fx/registry.js    特效白名单（tree-shaking 入口）
vendor/pixelfx/       原样 vendor 的 pixelfx
tools/serve.mjs       本地静态服务器
tools/build.mjs       esbuild 打包成 dist/（145KB）
tools/sheet.mjs       烘焙动作联系表
tools/poses.mjs       姿态试验台（调走路/跳/待机）
tools/shot.mjs        无浏览器出图（跑到指定状态写一帧 PNG）
tools/bench.mjs       逻辑压测（查有没有越跑越慢）
tools/bench-draw.mjs  连画一起压测（卡死往往发生在 draw 里）
tools/fake-ai.mjs     假玩家 AI（三种水平，给难度脚本共用）
tools/difficulty.mjs  难度采样：三种打法各跑一遍
tools/assert-maxalive.mjs  断言同屏活敌 ≤ 2
tools/assert-safe-fx.mjs   断言非法坐标不会让特效死循环
tools/probe-flow.mjs       模拟整局通关，验证流程
docs/                 方案 + M2/M3 完成记录
```

## 校验

```bash
node tools/assert-safe-fx.mjs     # 非法坐标不许让特效死循环（曾经因此真卡死过）
node tools/bench-draw.mjs 2000    # 连画一起压测，出现 NaN 坐标直接失败
node tools/bench.mjs 20000        # 逻辑每步耗时，看有没有退化
node tools/assert-maxalive.mjs    # 同屏活敌上限
node tools/probe-flow.mjs         # 能否从第一关打到 ALL CLEAR
node tools/difficulty.mjs         # 三种打法的通关率/用时/最低血量
node tools/shot.mjs boss          # 直接出一张 Boss 战截图
node tools/build.mjs              # 打包并看包体
```

## 调姿态

```bash
node tools/poses.mjs --run      # 跑步 8 帧
node tools/poses.mjs --jump     # 跳/落 4 帧
node tools/poses.mjs            # 待机 + 跑 + 跳
```

输出在 `output/poses/*.png`。改 `src/engine/pose.js` 里的 `RUN_KEYS` 再看，是调手感的快循环。

## 烘特效图

```bash
node tools/sheet.mjs melee/sword-slash --act   # output/sheet/melee-sword-slash.png
node tools/sheet.mjs ice/frost-nova --frames 12
```

只依赖 vendor 里的 pixelfx 源码，不需要装任何东西。

## 许可

`vendor/pixelfx` 为 MIT，见 `vendor/pixelfx/LICENSE` 与 `NOTICE.md`。
注意：pixelfx 仓库里的 Patch Pixel 字体（`gallery/fonts`）不在 MIT 覆盖范围内，本项目没有引入，
UI 用 `src/core/font.js` 自带的点阵字。
