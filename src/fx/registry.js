// 特效白名单：游戏实际用到的 pixelfx 效果，集中在这里 import。
//
// 为什么要白名单：vendor 里有 244 个效果，全打进包体是 2.1MB 源码。
// 只有这里 export 的才会被 esbuild 打进产物（tree-shaking）。

// —— 攻击（按武器分）
export * as slash from "../../vendor/pixelfx/src/fx/melee/sword-slash.js";
export * as double from "../../vendor/pixelfx/src/fx/melee/double-slash.js";
export * as cleave from "../../vendor/pixelfx/src/fx/melee/heavy-cleave.js";
export * as uppercut from "../../vendor/pixelfx/src/fx/melee/uppercut.js";
export * as thrust from "../../vendor/pixelfx/src/fx/melee/thrust.js";
export * as spearSweep from "../../vendor/pixelfx/src/fx/melee/spear-sweep.js";
export * as hammerSmash from "../../vendor/pixelfx/src/fx/melee/hammer-smash.js";
export * as daggerFlurry from "../../vendor/pixelfx/src/fx/melee/dagger-flurry.js";
export * as spinSlash from "../../vendor/pixelfx/src/fx/melee/spin-slash.js";

// —— 杂兵用的
export * as clawSwipe from "../../vendor/pixelfx/src/fx/melee/claw-swipe.js";

// —— 打击反馈
export * as hitSpark from "../../vendor/pixelfx/src/fx/impacts/hit-spark.js";
export * as critHit from "../../vendor/pixelfx/src/fx/impacts/crit-hit.js";
export * as damageNumber from "../../vendor/pixelfx/src/fx/ui/damage-number.js";

// —— 拾取物（循环特效，当"会闪的道具"用）
export * as heartPickup from "../../vendor/pixelfx/src/fx/pickups/heart-pickup.js";
export * as coinSpin from "../../vendor/pixelfx/src/fx/pickups/coin-spin.js";
export * as powerStar from "../../vendor/pixelfx/src/fx/pickups/power-star.js";


