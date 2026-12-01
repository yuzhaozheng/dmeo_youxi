# 闯关格斗（xiaoyouxi）

横版清关格斗小游戏。素材来自 [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx)（MIT）：
244 个代码驱动的像素特效 + 一套 3D 骨架转像素的角色系统。

**当前状态：M1 完成** —— 能走、能跳、三段连招、三种杂兵、四波清关、能赢能输。
下一步 M2（多关卡 + Boss）。见 [docs/方案.md](docs/方案.md) 与 [docs/计划-M0-M1.md](docs/计划-M0-M1.md)。

## 玩

```bash
node tools/serve.mjs 5188      # 然后打开 http://127.0.0.1:5188/
```

必须走 http（ES module 限制），双击 html 会被浏览器拦。

| 键 | 动作 |
|---|---|
| `A` / `D` | 移动 |
| `K` | 跳 |
| `J` | 攻击（连按三段：轻斩 → 十字斩 → 重劈） |
| `L` | 冲刺（0.18s 无敌） |
| `I` | 格挡（按住，减伤 80%） |
| `F1` | 调试浮层（FPS / 状态 / 判定） |

素材预览（pixelfx 原始 act 自动轮播）在 `preview.html`。

![战斗](docs/assets/m1-fight.png)

![清关](docs/assets/m1-clear.png)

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
src/main.js           启动 + 主循环（定步长 + hitstop + 抖屏）
src/platform/web.js   平台层（唯一碰 document / localStorage 的地方）
src/engine/           引擎：screen / time / input / pose / act
src/game/             玩法：player / enemy / combat / waves / levels / tint / dummy
src/scenes/battle.js  战斗场景 + HUD
src/fx/registry.js    特效白名单（tree-shaking 入口）
vendor/pixelfx/       原样 vendor 的 pixelfx
tools/serve.mjs       本地静态服务器
tools/sheet.mjs       烘焙动作联系表
tools/poses.mjs       姿态试验台（调走路/跳/待机）
docs/                 方案 + 计划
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
